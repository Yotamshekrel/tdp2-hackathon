-- The browser role may call the hack_* functions and nothing else.
-- The role is "anon" on Supabase and "anonymous" on Neon.
revoke all on schema judging from public;
revoke all on all tables in schema judging from public;
revoke all on all functions in schema judging from public;

do $$
declare
  v_function regprocedure;
  v_role text;
begin
  for v_function in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'hack\_%'
  loop
    execute format('revoke all on function %s from public', v_function);
    for v_role in select rolname from pg_roles where rolname in ('anon', 'anonymous') loop
      execute format('grant usage on schema public to %I', v_role);
      execute format('grant execute on function %s to %I', v_function, v_role);
    end loop;
  end loop;
end $$;
