-- Placeholder data for local development only.
insert into judging.teams (name, position) select 'Team ' || n, n from generate_series(1, 7) as n;
insert into judging.staff (attuid, kind, full_name) values
  ('aa111a', 'admin', 'Demo Admin'),
  ('jj111j', 'judge', 'Demo Judge One'),
  ('jj222j', 'judge', 'Demo Judge Two');
select judging.set_admin_password('demo-password');
