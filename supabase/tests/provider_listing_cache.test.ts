import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asAnon, asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const guestId = 'ffffffff-0000-4000-8000-000000000006';

describe('provider listing cache', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await db.query(`delete from public.provider_listings`);
    await db.query(`delete from public.provider_sync_runs`);
    await createTestUser(db, { id: guestId, email: 'g@hamlet.test', fullName: 'Guest', role: 'guest' });
  });

  const insert = (id: string, state: string, city: string, position: number) =>
    asServiceRole(db, tx =>
      tx.query(
        `insert into public.provider_listings (provider, listing_id, position, state, city, neighborhood, bedrooms, summary)
         values ('rayprop', $1, $2, $3, $4, 'Sabo', 2, $5::jsonb)
         on conflict (provider, listing_id) do update set position = excluded.position, seen_at = now()`,
        [id, position, state, city, JSON.stringify({ id, title: `Stay ${id}` })],
      ),
    );

  it('is service-role only: visitors and guests cannot read or write either table', async () => {
    await insert('A1', 'Lagos', 'Yaba', 0);
    for (const table of ['provider_listings', 'provider_sync_runs']) {
      await expect(asAnon(db, tx => tx.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/i);
      await expect(asUser(db, guestId, tx => tx.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/i);
    }
    await expect(
      asUser(db, guestId, tx => tx.query(`delete from public.provider_listings`)),
    ).rejects.toThrow(/permission denied/i);
    const own = await asServiceRole(db, tx => tx.query(`select count(*)::int as n from public.provider_listings`));
    expect(own.rows[0]).toEqual({ n: 1 });
  });

  it('refreshing a listing updates it instead of duplicating it', async () => {
    await insert('A1', 'Lagos', 'Yaba', 0);
    await insert('A1', 'Lagos', 'Yaba', 5);
    const { rows } = await asServiceRole(db, tx => tx.query(`select position from public.provider_listings where listing_id = 'A1'`));
    expect(rows).toEqual([{ position: 5 }]);
  });

  it('rejects another provider and blank ids', async () => {
    await expect(
      asServiceRole(db, tx => tx.query(`insert into public.provider_listings (provider, listing_id, summary) values ('other', 'x', '{}')`)),
    ).rejects.toThrow();
    await expect(
      asServiceRole(db, tx => tx.query(`insert into public.provider_listings (provider, listing_id, summary) values ('rayprop', '  ', '{}')`)),
    ).rejects.toThrow();
  });

  it('lists states with counts for the server only', async () => {
    await insert('A1', 'Lagos', 'Yaba', 0);
    await insert('A2', 'Lagos', 'Ikoyi', 1);
    await insert('A3', 'Ogun', 'Abeokuta', 2);
    const states = await asServiceRole(db, tx => tx.query(`select * from public.provider_listing_states('rayprop')`));
    expect(states.rows).toEqual([
      { name: 'Lagos', listing_count: 2 },
      { name: 'Ogun', listing_count: 1 },
    ]);
    await expect(asUser(db, guestId, tx => tx.query(`select * from public.provider_listing_states('rayprop')`))).rejects.toThrow(/permission denied/i);
    await expect(asAnon(db, tx => tx.query(`select * from public.provider_listing_states('rayprop')`))).rejects.toThrow(/permission denied/i);
  });

  it('records sync runs with a limited set of statuses', async () => {
    await asServiceRole(db, tx => tx.query(`insert into public.provider_sync_runs (provider, status, pages_read, listings_seen) values ('rayprop', 'complete', 19, 910)`));
    await expect(
      asServiceRole(db, tx => tx.query(`insert into public.provider_sync_runs (provider, status) values ('rayprop', 'banana')`)),
    ).rejects.toThrow();
  });
});
