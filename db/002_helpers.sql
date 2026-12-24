-- Internal helpers. Nothing here is callable from the browser.

-- Expected errors use code JX001, so API functions can return them as {ok: false, error}.
create function judging.fail(p_code text) returns void language plpgsql as $$
begin
  raise exception using errcode = 'JX001', message = p_code;
end $$;

create function judging.ok(p_data jsonb default '{}') returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', true, 'data', p_data, 'error', null)
$$;

create function judging.err(p_code text) returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', false, 'data', null, 'error', p_code)
$$;

create function judging.clean_attuid(p_attuid text) returns text language plpgsql immutable as $$
declare
  v_attuid text := lower(trim(coalesce(p_attuid, '')));
begin
  if v_attuid !~ '^[a-z][a-z0-9]{3,9}$' then perform judging.fail('invalid_attuid'); end if;
  return v_attuid;
end $$;

create function judging.clean_name(p_name text, p_max int default 80) returns text language plpgsql immutable as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if length(v_name) not between 2 and p_max then perform judging.fail('invalid_name'); end if;
  return v_name;
end $$;

create function judging.is_staff(p_attuid text, p_kind text) returns boolean language sql stable as $$
  select exists (select 1 from judging.staff where attuid = p_attuid and kind = p_kind)
$$;

create function judging.set_admin_password(p_password text) returns void language plpgsql
set search_path = judging, extensions, public, pg_temp as $$
begin
  if length(coalesce(p_password, '')) < 8 then perform judging.fail('weak_password'); end if;
  update judging.settings set admin_password_hash = crypt(p_password, gen_salt('bf', 10));
  delete from sessions where as_admin; -- a new password signs everyone out
end $$;

create function judging.set_join_code(p_code text) returns void language plpgsql as $$
begin
  if coalesce(p_code, '') !~ '^[A-Za-z0-9]{12,64}$' then perform judging.fail('weak_code'); end if;
  update judging.settings set join_code = p_code;
end $$;

create function judging.hash_token(p_token text) returns bytea language sql immutable as $$
  select sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
$$;

create function judging.create_session(p_attuid text, p_as_admin boolean) returns text language plpgsql as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into judging.sessions (token_hash, attuid, as_admin, expires_at)
  values (judging.hash_token(v_token), p_attuid, p_as_admin,
          now() + case when p_as_admin then interval '1 day' else interval '7 days' end);
  return v_token;
end $$;

create function judging.require_admin(p_token text) returns text language plpgsql stable as $$
declare
  v_attuid text;
begin
  select s.attuid into v_attuid
  from judging.sessions s join judging.staff f on f.attuid = s.attuid and f.kind = 'admin'
  where s.token_hash = judging.hash_token(p_token) and s.as_admin and s.expires_at > now();
  if v_attuid is null then perform judging.fail('not_admin'); end if;
  return v_attuid;
end $$;

create function judging.require_user(p_token text) returns judging.users language plpgsql stable as $$
declare
  v_user judging.users;
begin
  select u.* into v_user
  from judging.sessions s join judging.users u on u.attuid = s.attuid
  where s.token_hash = judging.hash_token(p_token) and not s.as_admin and s.expires_at > now();
  if v_user.attuid is null then perform judging.fail('invalid_session'); end if;
  if v_user.status = 'blocked' then perform judging.fail('blocked'); end if;
  return v_user;
end $$;

create function judging.log(p_actor text, p_action text, p_details jsonb default '{}') returns void language sql as $$
  insert into judging.audit_log (actor, action, details) values (p_actor, p_action, p_details)
$$;

-- Judges who count: everyone on the judges list, except those who registered and were blocked.
create function judging.active_judges() returns int language sql stable as $$
  select count(*)::int
  from judging.staff s left join judging.users u on u.attuid = s.attuid
  where s.kind = 'judge' and coalesce(u.status, 'active') <> 'blocked'
$$;

-- Call after any change that can affect scores: checks the weights and drops old tie decisions.
create function judging.after_score_change() returns void language plpgsql as $$
begin
  if judging.active_judges() * (select judge_weight from judging.settings) > 100 then
    perform judging.fail('weights_over_100');
  end if;
  update judging.teams set tiebreak = 0 where tiebreak <> 0;
end $$;

-- Each judge is worth judge_weight percent; the crowd average gets the rest.
-- If one side has no ratings for a team, the other side decides the whole score.
create function judging.team_scores()
returns table (team_id int, judge_average numeric, crowd_average numeric, judge_votes int, crowd_votes int, score numeric)
language sql stable as $$
  with share as (
    select judging.active_judges() * judge_weight as judges from judging.settings
  ), votes as (
    select r.team_id, u.role = 'judge' as is_judge,
           (r.readiness + r.wholeness + r.impact + r.feasibility + r.wowness) / 5.0 as average
    from judging.ratings r join judging.users u on u.attuid = r.attuid
    where u.status = 'active'
  ), averages as (
    select t.id, avg(v.average) filter (where v.is_judge) as judges, avg(v.average) filter (where not v.is_judge) as crowd,
           count(*) filter (where v.is_judge) as judge_votes, count(*) filter (where not v.is_judge) as crowd_votes
    from judging.teams t left join votes v on v.team_id = t.id
    group by t.id
  )
  select a.id, round(a.judges, 2), round(a.crowd, 2), a.judge_votes::int, a.crowd_votes::int,
         round(20 * case
           when a.judges is null then a.crowd
           when a.crowd is null then a.judges
           else (a.judges * s.judges + a.crowd * (100 - s.judges)) / 100
         end, 2)
  from averages a cross join share s
$$;

create function judging.ranked_results()
returns table (team_id int, rank int, tied boolean, score numeric, judge_average numeric, crowd_average numeric, judge_votes int, crowd_votes int)
language sql stable as $$
  select s.team_id,
         (rank() over (order by s.score desc nulls last, t.tiebreak desc))::int,
         s.score is not null and count(*) over (partition by s.score, t.tiebreak) > 1,
         s.score, s.judge_average, s.crowd_average, s.judge_votes, s.crowd_votes
  from judging.team_scores() s join judging.teams t on t.id = s.team_id
$$;
