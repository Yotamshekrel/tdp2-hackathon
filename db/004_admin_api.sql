-- API for admins. Every function starts with require_admin, before it looks at any argument.

create function public.hack_admin_login(p_attuid text, p_password text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_attuid text;
  v_hash text;
begin
  v_attuid := clean_attuid(p_attuid);
  if not is_staff(v_attuid, 'admin') then perform fail('invalid_credentials'); end if;
  -- One attempt at a time, so parallel guesses cannot slip past the count.
  perform pg_advisory_xact_lock(hashtext('admin_login:' || v_attuid));
  if (select count(*) from login_failures where attuid = v_attuid and failed_at > now() - interval '10 minutes') >= 10 then
    perform fail('too_many_attempts');
  end if;
  select admin_password_hash into v_hash from settings;
  if v_hash is null or crypt(coalesce(p_password, ''), v_hash) <> v_hash then
    insert into login_failures (attuid) values (v_attuid);
    if (select count(*) from login_failures where attuid = v_attuid and failed_at > now() - interval '10 minutes') = 10 then
      perform log(v_attuid, 'admin_locked');
    end if;
    return err('invalid_credentials'); -- not fail(): raising would undo the insert
  end if;
  delete from login_failures where attuid = v_attuid;
  perform log(v_attuid, 'admin_login');
  return ok(jsonb_build_object('token', create_session(v_attuid, true)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_state(p_token text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_settings settings;
begin
  v_admin := require_admin(p_token);
  select * into v_settings from settings;
  return ok(jsonb_build_object(
    'me', v_admin,
    'judgeWeight', v_settings.judge_weight,
    'joinCode', v_settings.join_code,
    'activeJudges', active_judges(),
    'votingClosed', v_settings.voting_closed,
    'currentTeamId', v_settings.current_team_id,
    'teams', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', id, 'name', name, 'position', position, 'isOpen', is_open) order by position, id), '[]') from teams),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object(
                'attuid', attuid, 'kind', kind, 'name', full_name) order by kind, full_name, attuid), '[]') from staff),
    'users', (select coalesce(jsonb_agg(jsonb_build_object(
                'attuid', attuid, 'name', full_name, 'role', role, 'teamId', team_id, 'status', status,
                'createdAt', created_at) order by created_at, attuid), '[]') from users),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object(
                  'attuid', attuid, 'teamId', team_id, 'readiness', readiness, 'wholeness', wholeness,
                  'impact', impact, 'feasibility', feasibility, 'wowness', wowness) order by team_id, attuid), '[]') from ratings),
    'results', (select coalesce(jsonb_agg(jsonb_build_object(
                  'teamId', team_id, 'rank', rank, 'tied', tied, 'score', score, 'judgeAverage', judge_average,
                  'crowdAverage', crowd_average, 'judgeVotes', judge_votes, 'crowdVotes', crowd_votes)
                  order by rank, team_id), '[]') from ranked_results()),
    'log', (select coalesce(jsonb_agg(jsonb_build_object(
              'id', id, 'at', created_at, 'actor', actor, 'action', action, 'details', details - 'backup') order by id desc), '[]')
            from (select * from audit_log order by id desc limit 100) recent)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

-- ---------- Running the event ----------

create function public.hack_admin_present(p_token text, p_team_id int) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
begin
  v_admin := require_admin(p_token);
  update teams set is_open = true where id = p_team_id;
  if not found then perform fail('unknown_team'); end if;
  update settings set current_team_id = p_team_id;
  perform log(v_admin, 'present', jsonb_build_object('teamId', p_team_id));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_hide_team(p_token text, p_team_id int) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
begin
  v_admin := require_admin(p_token);
  update teams set is_open = false where id = p_team_id;
  if not found then perform fail('unknown_team'); end if;
  update settings set current_team_id = null where current_team_id = p_team_id;
  perform log(v_admin, 'hide_team', jsonb_build_object('teamId', p_team_id));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_set_voting(p_token text, p_closed boolean) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
begin
  v_admin := require_admin(p_token);
  if p_closed is null then perform fail('invalid_value'); end if;
  update settings set voting_closed = p_closed;
  if not p_closed then perform after_score_change(); end if;
  perform log(v_admin, case when p_closed then 'close_voting' else 'reopen_voting' end);
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_break_tie(p_token text, p_team_id int) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_rank int;
begin
  v_admin := require_admin(p_token);
  if not (select voting_closed from settings) then perform fail('voting_open'); end if;
  select rank into v_rank from ranked_results() where team_id = p_team_id and tied;
  if v_rank is null then perform fail('not_tied'); end if;
  -- Teams settled earlier (better rank) keep a higher number; undecided teams stay at 0.
  update teams set tiebreak = 1000 - v_rank where id = p_team_id;
  perform log(v_admin, 'break_tie', jsonb_build_object('teamId', p_team_id, 'rank', v_rank));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_set_weight(p_token text, p_weight numeric) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
begin
  v_admin := require_admin(p_token);
  if p_weight is null or p_weight not between 0 and 100 then perform fail('invalid_value'); end if;
  update settings set judge_weight = p_weight;
  perform after_score_change();
  perform log(v_admin, 'set_weight', jsonb_build_object('weight', p_weight));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

-- p_include_users = false: clear ratings only. true: also remove everyone who registered.
create function public.hack_admin_reset(p_token text, p_include_users boolean) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_backup jsonb;
begin
  v_admin := require_admin(p_token);
  if p_include_users is null then perform fail('invalid_value'); end if;
  perform 1 from settings for update; -- wait for ratings that are being saved
  -- Kept in the log, not shown in the app, in case someone resets real results by mistake.
  v_backup := jsonb_build_object('ratings', (select jsonb_agg(to_jsonb(r)) from ratings r),
                                 'users', (select jsonb_agg(to_jsonb(u)) from users u));
  delete from ratings where true;
  if p_include_users then
    delete from sessions where not as_admin;
    delete from users where true;
  end if;
  update teams set is_open = false, tiebreak = 0 where true;
  update settings set current_team_id = null, voting_closed = false, round = round + 1;
  perform log(v_admin, 'reset', jsonb_build_object('includeUsers', p_include_users, 'backup', v_backup));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

-- ---------- Teams ----------

create function public.hack_admin_save_team(p_token text, p_team_id int, p_name text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_name text;
begin
  v_admin := require_admin(p_token);
  v_name := clean_name(p_name, 60);
  if p_team_id is null then
    insert into teams (name, position) values (v_name, (select coalesce(max(position), 0) + 1 from teams));
  else
    update teams set name = v_name where id = p_team_id;
    if not found then perform fail('unknown_team'); end if;
  end if;
  perform log(v_admin, 'save_team', jsonb_build_object('teamId', p_team_id, 'name', v_name));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_delete_team(p_token text, p_team_id int) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_name text;
begin
  v_admin := require_admin(p_token);
  if exists (select 1 from users where team_id = p_team_id) or exists (select 1 from ratings where team_id = p_team_id) then
    perform fail('team_in_use');
  end if;
  delete from teams where id = p_team_id returning name into v_name;
  if v_name is null then perform fail('unknown_team'); end if;
  perform log(v_admin, 'delete_team', jsonb_build_object('name', v_name));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_order_teams(p_token text, p_team_ids int[]) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
begin
  v_admin := require_admin(p_token);
  if (select array_agg(id order by id) from teams) is distinct from (select array_agg(id order by id) from unnest(p_team_ids) as id) then
    perform fail('invalid_order');
  end if;
  update teams t set position = o.position from unnest(p_team_ids) with ordinality as o (id, position) where o.id = t.id;
  perform log(v_admin, 'order_teams');
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

-- ---------- People ----------

create function public.hack_admin_add_staff(p_token text, p_attuid text, p_kind text, p_name text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_attuid text;
  v_name text;
  v_is_new boolean;
begin
  v_admin := require_admin(p_token);
  v_attuid := clean_attuid(p_attuid);
  v_name := clean_name(p_name);
  if p_kind is null or p_kind not in ('admin', 'judge') then perform fail('invalid_value'); end if;
  v_is_new := not is_staff(v_attuid, p_kind);
  insert into staff (attuid, kind, full_name) values (v_attuid, p_kind, v_name)
  on conflict (attuid, kind) do update set full_name = excluded.full_name;
  if p_kind = 'judge' and v_is_new then
    update users set role = 'judge', team_id = null, status = case when status = 'pending' then 'active' else status end
    where attuid = v_attuid;
    perform after_score_change();
  end if;
  perform log(v_admin, 'add_staff', jsonb_build_object('attuid', v_attuid, 'kind', p_kind));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_remove_staff(p_token text, p_attuid text, p_kind text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_attuid text;
begin
  v_admin := require_admin(p_token);
  v_attuid := clean_attuid(p_attuid);
  perform 1 from settings for update; -- two admins cannot remove each other at the same moment
  if p_kind = 'admin' and (select count(*) from staff where kind = 'admin') <= 1 then perform fail('last_admin'); end if;
  delete from staff where attuid = v_attuid and kind = p_kind;
  if not found then perform fail('unknown_user'); end if;
  if p_kind = 'judge' then
    update users set role = 'viewer' where attuid = v_attuid and role = 'judge';
    perform after_score_change();
  end if;
  perform log(v_admin, 'remove_staff', jsonb_build_object('attuid', v_attuid, 'kind', p_kind));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_admin_approve_judge(p_token text, p_attuid text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_attuid text;
  v_name text;
begin
  v_admin := require_admin(p_token);
  v_attuid := clean_attuid(p_attuid);
  update users set status = 'active' where attuid = v_attuid and role = 'judge' and status = 'pending'
  returning full_name into v_name;
  if v_name is null then perform fail('unknown_user'); end if;
  insert into staff (attuid, kind, full_name) values (v_attuid, 'judge', v_name) on conflict do nothing;
  perform after_score_change();
  perform log(v_admin, 'approve_judge', jsonb_build_object('attuid', v_attuid));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

-- Sets name, role, team and blocked state together, and keeps the judges list in step with the role.
create function public.hack_admin_update_user(p_token text, p_attuid text, p_name text, p_role text, p_team_id int, p_blocked boolean)
returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_admin text;
  v_attuid text;
  v_name text;
  v_team_id int;
  v_old users;
  v_new_status text;
  v_unapproved boolean;
begin
  v_admin := require_admin(p_token);
  v_attuid := clean_attuid(p_attuid);
  v_name := clean_name(p_name);
  v_team_id := case when p_role = 'participant' then p_team_id end;
  if p_role is null or p_role not in ('judge', 'participant', 'viewer') or p_blocked is null then perform fail('invalid_value'); end if;
  if p_role = 'participant' and not exists (select 1 from teams where id = v_team_id) then perform fail('team_required'); end if;
  select * into v_old from users where attuid = v_attuid for update;
  if v_old.attuid is null then perform fail('unknown_user'); end if;
  -- Someone who called themselves a judge stays unapproved until approve_judge, whatever else changes here.
  v_unapproved := p_role = 'judge' and v_old.role = 'judge' and not is_staff(v_attuid, 'judge');
  v_new_status := case when p_blocked then 'blocked' when v_unapproved then 'pending' else 'active' end;
  update users set full_name = v_name, role = p_role, team_id = v_team_id, status = v_new_status where attuid = v_attuid;
  if v_unapproved then
    null;
  elsif p_role = 'judge' then
    insert into staff (attuid, kind, full_name) values (v_attuid, 'judge', v_name)
    on conflict (attuid, kind) do update set full_name = excluded.full_name;
  else
    delete from staff where attuid = v_attuid and kind = 'judge';
  end if;
  delete from ratings where attuid = v_attuid and team_id = v_team_id; -- nobody rates their own team
  if (v_old.role, v_old.team_id, v_old.status) is distinct from (p_role, v_team_id, v_new_status) then
    perform after_score_change();
  end if;
  perform log(v_admin, 'update_user',
              jsonb_build_object('attuid', v_attuid, 'role', p_role, 'teamId', v_team_id, 'blocked', p_blocked));
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;
