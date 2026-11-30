-- Tighten table privileges for the API roles (anon, authenticated).
--
-- Supabase grants anon and authenticated every privilege (including TRUNCATE, REFERENCES and
-- TRIGGER) on every new table in the public schema. Row-level security stops most API writes,
-- but TRUNCATE is not subject to RLS and a policy mistake would be one step from a data leak, so
-- security should not rest on RLS alone.
--
-- What the app actually needs (audited from app/, src/ and supabase/functions/):
--   * anon: read currency_exchange_rates and the public_properties view. Nothing else; public
--     discovery goes through those two and through the public RPCs, which are SECURITY DEFINER.
--   * authenticated: read tables (RLS decides which rows). The only direct writes made through
--     PostgREST are INSERT into bookings and partner_applications and UPDATE of admin_notifications.
--     Every other mutation goes through SECURITY DEFINER RPCs or triggers, which run as the function
--     owner and do not depend on these grants.
--   * service_role (edge functions) is not touched.
--
-- Idempotent: safe to run more than once. Function grants, sequence grants and the storage schema
-- are not changed.
--
-- Rollback: this only removes privileges. To restore the previous broad state run
--   grant all on all tables in schema public to anon, authenticated;
--   alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
-- (a snapshot of the exact previous ACLs is taken before this is applied to production).

do $privileges$
declare
  rel record;
  anon_readable constant text[] := array['currency_exchange_rates', 'public_properties'];
  insertable constant text[] := array['bookings', 'partner_applications'];
  updatable constant text[] := array['admin_notifications'];
begin
  for rel in
    select c.relname, c.relkind
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    -- anon
    execute format('revoke all on public.%I from anon', rel.relname);
    if rel.relname = any (anon_readable) then
      execute format('grant select on public.%I to anon', rel.relname);
    end if;

    -- authenticated: never TRUNCATE, REFERENCES, TRIGGER or DELETE through the API
    execute format('revoke truncate, references, trigger, delete on public.%I from authenticated', rel.relname);

    if rel.relkind in ('v', 'm') then
      execute format('revoke insert, update on public.%I from authenticated', rel.relname);
    else
      if not (rel.relname = any (insertable)) then
        execute format('revoke insert on public.%I from authenticated', rel.relname);
      end if;
      if not (rel.relname = any (updatable)) then
        execute format('revoke update on public.%I from authenticated', rel.relname);
      end if;
    end if;
  end loop;
end
$privileges$;

-- New tables are no longer open to the API roles by default. A migration that adds a table the
-- app reads or writes through PostgREST must now grant exactly what it needs, for example
--   grant select on public.new_table to authenticated;
-- service_role keeps its default privileges.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
