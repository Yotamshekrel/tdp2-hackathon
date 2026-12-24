-- Tables live in a private schema. Browsers can only call the public.hack_* functions.
create schema if not exists judging;
create extension if not exists pgcrypto;

create table judging.teams (
  id int generated always as identity primary key,
  name text not null check (length(name) between 1 and 60),
  position int not null,
  is_open boolean not null default false,
  tiebreak int not null default 0
);

create table judging.settings (
  id int primary key default 1 check (id = 1),
  judge_weight numeric(5, 2) not null default 10 check (judge_weight between 0 and 100),
  current_team_id int references judging.teams (id) on delete set null,
  voting_closed boolean not null default false,
  round int not null default 1, -- goes up on reset, so phones drop unsent ratings from a rehearsal
  admin_password_hash text,
  join_code text -- part of the link people get; without it nobody new can register (null = not required)
);
insert into judging.settings default values;

-- People the admins listed in advance. One person can be both an admin and a judge.
create table judging.staff (
  attuid text not null,
  kind text not null check (kind in ('admin', 'judge')),
  full_name text not null default '',
  primary key (attuid, kind)
);

create table judging.users (
  attuid text primary key,
  full_name text not null,
  role text not null check (role in ('judge', 'participant', 'viewer')),
  team_id int references judging.teams (id),
  status text not null default 'active' check (status in ('active', 'pending', 'blocked')),
  created_at timestamptz not null default now(),
  check ((role = 'participant') = (team_id is not null))
);

create table judging.sessions (
  token_hash bytea primary key,
  attuid text not null,
  as_admin boolean not null,
  expires_at timestamptz not null
);

create table judging.ratings (
  attuid text not null references judging.users (attuid) on delete cascade,
  team_id int not null references judging.teams (id),
  readiness int not null check (readiness between 1 and 5),
  wholeness int not null check (wholeness between 1 and 5),
  impact int not null check (impact between 1 and 5),
  feasibility int not null check (feasibility between 1 and 5),
  wowness int not null check (wowness between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (attuid, team_id)
);
create index ratings_team_id on judging.ratings (team_id);

create table judging.login_failures (
  attuid text not null,
  failed_at timestamptz not null default now()
);

create table judging.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor text not null,
  action text not null,
  details jsonb not null default '{}'
);
