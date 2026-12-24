-- API for everyone. No function here returns results or ratings of other people.

-- First step of signing in: which path should the app show for this ATTUID?
create function public.hack_lookup(p_attuid text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_attuid text;
begin
  v_attuid := clean_attuid(p_attuid);
  return ok(jsonb_build_object(
    'isAdmin', is_staff(v_attuid, 'admin'),
    'isJudge', is_staff(v_attuid, 'judge'),
    'isRegistered', exists (select 1 from users where attuid = v_attuid)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_teams() returns jsonb language sql security definer
set search_path = judging, extensions, public, pg_temp as $$
  select ok(coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by position, id), '[]')) from teams
$$;

create function public.hack_login(p_attuid text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_attuid text;
  v_status text;
begin
  v_attuid := clean_attuid(p_attuid);
  select status into v_status from users where attuid = v_attuid;
  if v_status is null then perform fail('not_registered'); end if;
  if v_status = 'blocked' then perform fail('blocked'); end if;
  return ok(jsonb_build_object('token', create_session(v_attuid, false)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_register(p_attuid text, p_name text, p_role text, p_team_id int default null, p_code text default null)
returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_attuid text;
  v_name text;
  v_listed_judge boolean;
  v_role text;
begin
  v_attuid := clean_attuid(p_attuid);
  v_name := clean_name(p_name);
  v_listed_judge := is_staff(v_attuid, 'judge');
  v_role := case when v_listed_judge then 'judge' else p_role end;
  if (select join_code is not null and join_code is distinct from p_code from settings) then perform fail('invalid_code'); end if;
  if v_role is null or v_role not in ('judge', 'participant', 'viewer') then perform fail('invalid_role'); end if;
  if v_role = 'participant' and not exists (select 1 from teams where id = p_team_id) then
    perform fail('team_required');
  end if;
  insert into users (attuid, full_name, role, team_id, status)
  values (v_attuid, v_name, v_role,
          case when v_role = 'participant' then p_team_id end,
          case when v_role = 'judge' and not v_listed_judge then 'pending' else 'active' end)
  on conflict (attuid) do nothing;
  if not found then perform fail('already_registered'); end if;
  return ok(jsonb_build_object('token', create_session(v_attuid, false)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_logout(p_token text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
begin
  delete from sessions where token_hash = hash_token(p_token) or expires_at < now();
  return ok();
end $$;

-- Everything a voter screen needs. It only includes the caller's own ratings.
create function public.hack_state(p_token text) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_user users;
  v_settings settings;
begin
  v_user := require_user(p_token);
  select * into v_settings from settings;
  return ok(jsonb_build_object(
    'me', jsonb_build_object('attuid', v_user.attuid, 'name', v_user.full_name, 'role', v_user.role,
                             'teamId', v_user.team_id, 'status', v_user.status),
    'votingClosed', v_settings.voting_closed,
    'currentTeamId', v_settings.current_team_id,
    'round', v_settings.round,
    'teams', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', id, 'name', name, 'position', position, 'isOpen', is_open) order by position, id), '[]') from teams),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object(
                  'teamId', team_id, 'readiness', readiness, 'wholeness', wholeness, 'impact', impact,
                  'feasibility', feasibility, 'wowness', wowness) order by team_id), '[]')
                from ratings where attuid = v_user.attuid)));
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;

create function public.hack_rate(p_token text, p_team_id int, p_readiness int, p_wholeness int, p_impact int,
                                 p_feasibility int, p_wowness int) returns jsonb language plpgsql security definer
set search_path = judging, extensions, public, pg_temp as $$
declare
  v_user users;
  v_closed boolean;
begin
  v_user := require_user(p_token);
  -- The locks make closing, resetting and moving people wait for ratings that are being saved right now.
  select voting_closed into v_closed from settings for share;
  perform 1 from users where attuid = v_user.attuid for share;
  v_user := require_user(p_token);
  if v_user.status = 'pending' then perform fail('pending_approval'); end if;
  if v_closed then perform fail('voting_closed'); end if;
  if v_user.team_id = p_team_id then perform fail('own_team'); end if;
  if not exists (select 1 from teams where id = p_team_id and is_open) then perform fail('team_not_open'); end if;
  if exists (select 1 from unnest(array[p_readiness, p_wholeness, p_impact, p_feasibility, p_wowness]) as score
             where score is null or score not between 1 and 5) then
    perform fail('invalid_score');
  end if;
  insert into ratings (attuid, team_id, readiness, wholeness, impact, feasibility, wowness)
  values (v_user.attuid, p_team_id, p_readiness, p_wholeness, p_impact, p_feasibility, p_wowness)
  on conflict (attuid, team_id) do update set
    readiness = excluded.readiness, wholeness = excluded.wholeness, impact = excluded.impact,
    feasibility = excluded.feasibility, wowness = excluded.wowness, updated_at = now();
  return ok();
exception when sqlstate 'JX001' then return err(sqlerrm);
end $$;
