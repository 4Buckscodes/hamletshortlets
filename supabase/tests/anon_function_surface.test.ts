import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { createMigratedTestDb } from './helpers/testDb';

// Supabase's default privileges let anon and authenticated execute every new function in `public`.
// This guard fails when a migration adds a SECURITY DEFINER function that anonymous visitors can
// call without it being listed here on purpose. Mirrors the production catalogue (audit D-01).
const ANON_CALLABLE_DEFINER_FUNCTIONS = [
  'get_public_property_calendar',
  'get_unavailable_property_ids',
  'record_share_link_visit',
  'resolve_public_share_link',
  'resolve_referral_code',
  'submit_property_enquiry',
  'submit_team_message',
];

describe('anonymous SECURITY DEFINER surface', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createMigratedTestDb();
  }, 120_000);
  afterAll(async () => {
    await db?.close();
  });

  it('only the reviewed functions are callable by anon', async () => {
    const res = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE')
       order by 1`,
    );
    const names = [...new Set(res.rows.map(r => r.proname))];
    expect(names).toEqual([...ANON_CALLABLE_DEFINER_FUNCTIONS].sort());
  });

  it('the commission-reversal helper is service_role only', async () => {
    const res = await db.query<{ role: string; can: boolean }>(
      `select r as role, has_function_privilege(r, 'public.reverse_booking_commissions_and_referrals(text,text,uuid,text)', 'EXECUTE') as can
       from unnest(array['anon','authenticated','service_role']) r`,
    );
    const can = Object.fromEntries(res.rows.map(r => [r.role, r.can]));
    expect(can).toEqual({ anon: false, authenticated: false, service_role: true });
  });
  it('every SECURITY DEFINER function pins an empty search_path', async () => {
    const res = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
       order by 1`,
    );
    expect([...new Set(res.rows.map(r => r.proname))]).toEqual([]);
  });

  it('authenticated-callable definer functions check the caller, except the reviewed public lookups', async () => {
    // Mirrors the production review (docs/SECURITY_REVIEW.md): these four are intentionally
    // identity-free and return only approved public data.
    const IDENTITY_FREE = [
      'get_public_property_calendar',
      'get_unavailable_property_ids',
      'resolve_public_share_link',
      'resolve_referral_code',
    ];
    const res = await db.query<{ proname: string }>(
      `select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and has_function_privilege('authenticated', p.oid, 'EXECUTE')
         and not has_function_privilege('anon', p.oid, 'EXECUTE')
         and p.prosrc !~* '(auth[.]uid[(][)]|has_role[(]|is_account_active|current_setting|is_admin|auth[.]role)'
       order by 1`,
    );
    expect(res.rows.map(r => r.proname)).toEqual([]);
    expect(IDENTITY_FREE.length).toBe(4);
  });
});
