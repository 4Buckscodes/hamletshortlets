# Applying the Stay File migration to production

**Migration:** `supabase/migrations/20261221120000_stay_file_host_sections.sql`
**Rollback:** `supabase/rollbacks/20261221120000_stay_file_host_sections.rollback.sql`
**Project:** `jopnnevqnwrpldrojmdu`

Follow `docs/DATABASE_RELEASE_CHECKLIST.md` for the governance rules. This page covers only this migration.

## What it does and what happens without it

Additive only: two new tables (`property_stay_file`, `area_guide_places`) and three functions
(`save_property_stay_file`, `admin_save_area_place`, `get_guest_booking_stay_file`). No existing table,
column, policy or function changes.

Until it is applied:

- The guest Stay File still opens, with the booking and arrival details only.
- The host editor (partner edit page) and the admin Area guides screen show an error.
- Guests see no essentials, quirks, house rules or "Around you".

It depends only on objects production already has: `properties`, `bookings`, `profiles`,
`admin_audit_log`, `has_role`, `can_manage_property` and `is_account_active`.

## Do not use `supabase db push`

On 2026-12-21 production was missing five repository migrations. Four are deliberately unapplied
(see `docs/DATABASE_MIGRATION_RECONCILIATION.md`):

| Version | Status |
| --- | --- |
| `20261024180000` Wayfinder arrival guidance | Intentionally pending |
| `20261130140000`, `20261130143000`, `20261130210000` owner-agent deals | Intentionally pending; unfinished feature |
| `20261221120000` Stay File | **The one to apply** |

A push would deploy all five. Apply this one file only.

## Steps

1. **Owner approval.** Get explicit approval to change production.
2. **Backup.** Supabase Dashboard, Database, Backups: take a manual backup.
3. **Local check.** `npm test` passes, including `supabase/tests/stay_file.test.ts` and `table_privileges.test.ts`.
4. **Apply only this file.** Either run its contents in the Supabase SQL editor, or use the Supabase MCP
   `apply_migration` with name `stay_file_host_sections` and the file's SQL. Do not run `db push`.
5. **Align history (rule 1 of the checklist).** Applying through the dashboard or MCP stamps the apply time.
   Rename the repository file to the version `supabase_migrations.schema_migrations` recorded (keep the name)
   and merge, or insert the row under the repository version `20261221120000`. Rename the rollback file the same way.
6. **Verify** with the queries below.
7. **Try it** with one real listing and booking (see "Smoke test").

## Verification queries (read-only)

```sql
-- Both tables exist with RLS on
select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename in ('property_stay_file', 'area_guide_places');

-- The three functions exist and are SECURITY DEFINER; none is executable by anon
select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') as anon_can_run
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('save_property_stay_file', 'admin_save_area_place', 'get_guest_booking_stay_file');

-- History matches the repository: expect exactly one row
select version, name from supabase_migrations.schema_migrations where version = '20261221120000';
```

Expected: both tables `rowsecurity = true`; three functions with `prosecdef = true` and `anon_can_run = false`; one history row.

## Smoke test

1. As a partner who manages an approved listing, open the listing's edit page. Fill in two essentials and one quirk, tick the confirmation and save. The page shows "Last confirmed by you on <today>".
2. As an admin, open `/admin/places` and add one place for that listing's area, using the area name exactly as the listing has it.
3. As the guest with a confirmed booking on that listing, open "Open Stay File". Check the essentials with the confirmation date, the house rules, the quirk and the place.
4. As a guest with a different booking, confirm none of the above leaks across listings.

## Rollback

Deploy the app version without the Stay File host sections first (the guest page tolerates the functions
being missing), then run the rollback file in a transaction. It refuses to run if any host has signed off or
any place exists: export that content before dropping it.
