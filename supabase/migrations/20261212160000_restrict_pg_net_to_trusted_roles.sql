-- Restrict pg_net to trusted server-side roles.
--
-- The extension is non-relocatable in this Supabase project, so its schema remains
-- "net". The scheduled HAMLET jobs execute as postgres and must retain access.
-- Extension functions are owned by supabase_admin; that owner retains inherent
-- control. service_role and supabase_functions_admin are retained for trusted
-- server-side workflows. Browser API roles receive neither schema USAGE nor EXECUTE.
--
-- This migration is conditional so local/PGlite environments without pg_net can
-- still apply the application migrations safely.

begin;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'net') then
    execute 'revoke all on schema net from public, anon, authenticated';
    execute 'grant usage on schema net to postgres, supabase_admin, supabase_functions_admin, service_role';

    execute 'revoke execute on all functions in schema net from public, anon, authenticated';
    execute 'grant execute on all functions in schema net to postgres, supabase_functions_admin, service_role';
  end if;
end
$$;

commit;
