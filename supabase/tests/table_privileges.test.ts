import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMigratedTestDb } from './helpers/testDb.ts';

/**
 * 20261130203939 removes the broad privileges Supabase grants the API roles by default.
 * These tests assert the resulting allow-list from the catalog, so a later migration that
 * widens a grant (or adds a table the API roles can write) fails here.
 */
describe('API role table privileges', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });

  afterAll(async () => {
    await db?.close();
  });

  const ANON_READABLE = ['currency_exchange_rates', 'public_properties'];
  const AUTH_INSERTABLE = ['bookings', 'owner_agent_deal_offers', 'partner_applications'];
  const AUTH_UPDATABLE = ['admin_notifications', 'owner_agent_deal_offers'];

  async function privileges(role: 'anon' | 'authenticated' | 'service_role') {
    const { rows } = await db.query<{ relname: string; kind: string; priv: string; granted: boolean }>(
      `select c.relname, c.relkind as kind, p.priv, has_table_privilege($1, c.oid, p.priv) as granted
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
         cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(priv)
        where c.relkind in ('r', 'p', 'v', 'm')
        order by c.relname, p.priv`,
      [role],
    );
    return rows;
  }

  it('gives anon nothing except the public read surfaces', async () => {
    const granted = (await privileges('anon')).filter(r => r.granted);
    const tables = [...new Set(granted.map(r => r.relname))].sort();
    expect(tables).toEqual(ANON_READABLE);
    expect(granted.every(r => r.priv === 'SELECT')).toBe(true);
  });

  it('never lets authenticated delete, truncate, reference or add triggers', async () => {
    const bad = (await privileges('authenticated')).filter(
      r => r.granted && ['DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'].includes(r.priv),
    );
    expect(bad).toEqual([]);
  });

  it('limits authenticated direct writes to the three the app makes', async () => {
    const rows = (await privileges('authenticated')).filter(r => r.granted);
    const inserts = rows.filter(r => r.priv === 'INSERT').map(r => r.relname).sort();
    const updates = rows.filter(r => r.priv === 'UPDATE').map(r => r.relname).sort();
    expect(inserts).toEqual(AUTH_INSERTABLE);
    expect(updates).toEqual(AUTH_UPDATABLE);
  });

  it('keeps authenticated able to read every table (row-level security decides which rows)', async () => {
    const rows = (await privileges('authenticated')).filter(r => r.priv === 'SELECT');
    const unreadable = rows.filter(r => !r.granted).map(r => r.relname);
    // Tables with no client reads at all are service-role only by design.
    expect(unreadable.sort()).toEqual([
      'customer_email_notifications',
      'external_booking_request_sources',
      'paystack_checkout_references',
      'provider_listings',
      'provider_partner_assignments',
      'provider_sync_runs',
      'rayprop_booking_notification_outbox',
    ]);
  });

  it('does not touch service_role', async () => {
    const rows = await privileges('service_role');
    const tables = rows.filter(r => r.kind === 'r');
    expect(tables.every(r => r.granted)).toBe(true);
  });

  it('does not open new tables to the API roles by default', async () => {
    await db.exec(`create table public.zz_new_table_probe (id int primary key)`);
    try {
      const { rows } = await db.query<{ anon: boolean; auth: boolean; svc: boolean }>(
        `select has_table_privilege('anon', 'public.zz_new_table_probe', 'SELECT') as anon,
                has_table_privilege('authenticated', 'public.zz_new_table_probe', 'SELECT') as auth,
                has_table_privilege('service_role', 'public.zz_new_table_probe', 'SELECT') as svc`,
      );
      expect(rows[0]).toEqual({ anon: false, auth: false, svc: true });
    } finally {
      await db.exec(`drop table public.zz_new_table_probe`);
    }
  });

  it('is idempotent', async () => {
    const before = JSON.stringify(await privileges('authenticated'));
    const { readFile } = await import('node:fs/promises');
    const hardeningPath = new URL('../migrations/20261130203939_tighten_table_privileges.sql', import.meta.url);
    const restorePath = new URL('../migrations/20261130210000_restore_owner_agent_deal_offer_api_grants.sql', import.meta.url);
    await db.exec(await readFile(hardeningPath, 'utf8'));
    await db.exec(await readFile(restorePath, 'utf8'));
    expect(JSON.stringify(await privileges('authenticated'))).toBe(before);
  });
});
