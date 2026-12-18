import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asAnon, asUser, createMigratedTestDb, createTestUser } from './helpers/testDb';

const PROPOSAL = readFileSync(
  'supabase/operations/proposals/public_properties_view_owner_production_safe.sql',
  'utf8',
);
const ROLLBACK = readFileSync(
  'supabase/rollbacks/public_properties_view_owner_production_safe.rollback.sql',
  'utf8',
);

const OPTIONAL = ['city', 'public_location_summary', 'public_landmarks', 'location_accuracy', 'wayfinder_status'];
const VERIFIED_ALL = { ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' };

describe('production-safe public_properties view proposal', () => {
  let db: PGlite;
  let approvedId: string;
  let pendingId: string;

  async function createProperty(ownerId: string, adminId: string, title: string, approve: boolean) {
    const id = await asUser(db, ownerId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title,
            property_type: 'Serviced apartment',
            area: 'Ikoyi',
            public_address: '8 Bourdillon Road, Ikoyi',
            nightly_rate: 150_000,
            cleaning_fee: 25_000,
            mandatory_charges: [{ label: 'Cleaning (mandatory)', amount: 25_000 }],
            refundable_deposit: 100_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 Queen beds',
            amenities: ['24/7 Power'],
            image_urls: ['/images/prop/living-1.jpg'],
            house_rules: ['No smoking'],
          }),
          JSON.stringify({
            authority_basis: 'Registered title deed',
            submitted_role: 'Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return rows[0].id;
    });
    if (approve) {
      await asUser(db, adminId, async tx => {
        await tx.query(`select public.review_partner_property($1,'approved','Verified across all four pillars.',$2::jsonb)`, [
          id,
          JSON.stringify(VERIFIED_ALL),
        ]);
      });
    }
    return id;
  }

  const viewCols = async () =>
    (
      await db.query<{ column_name: string; data_type: string }>(
        `select attname as column_name, format_type(atttypid, atttypmod) as data_type
           from pg_attribute where attrelid = 'public.public_properties'::regclass and attnum > 0 and not attisdropped
          order by attnum`,
      )
    ).rows;

  beforeAll(async () => {
    db = await createMigratedTestDb();
    const adminId = await createTestUser(db, { email: 'ops@hamlet.rest', fullName: 'Ops', role: 'admin' });
    const ownerId = await createTestUser(db, { email: 'owner@hamlet.rest', fullName: 'Owner', role: 'partner' });
    approvedId = await createProperty(ownerId, adminId, 'Ikoyi Approved Two-Bedroom', true);
    pendingId = await createProperty(ownerId, adminId, 'Yaba Pending Residence', false);
  });
  afterAll(async () => {
    if (db) await db.close();
  });

  it('is idempotent where the Wayfinder columns exist and keeps the view shape', async () => {
    const before = await viewCols();
    await db.exec(PROPOSAL);
    await db.exec(PROPOSAL);
    expect(await viewCols()).toEqual(before);
    const rows = await asAnon(db, async tx =>
      (await tx.query<{ id: string; city: string | null }>(`select id, city from public.public_properties`)).rows,
    );
    expect(rows.map(r => r.id)).toEqual([approvedId]);
    expect(rows[0].city).toBe('Lagos');
  });

  it('applies to a production-like schema without the Wayfinder columns', async () => {
    // Recreate production's state: legacy to_jsonb view owned by the superuser, no Wayfinder columns.
    const before = await viewCols();
    await db.exec(ROLLBACK);
    await db.exec(`alter table public.properties
      drop column city, drop column public_location_summary, drop column public_landmarks,
      drop column location_accuracy, drop column wayfinder_status`);
    const legacyOwner = await db.query<{ o: string }>(
      `select pg_get_userbyid(relowner) o from pg_class where oid='public.public_properties'::regclass`,
    );
    expect(legacyOwner.rows[0].o).not.toBe('hamlet_public_view_owner');
    expect((await viewCols()).map(c => c.column_name)).toEqual(before.map(c => c.column_name));

    await db.exec(PROPOSAL); // must NOT fail on the missing columns

    const after = await viewCols();
    expect(after).toEqual(before); // identical names, order and types
    const owner = await db.query<{ o: string }>(
      `select pg_get_userbyid(relowner) o from pg_class where oid='public.public_properties'::regclass`,
    );
    expect(owner.rows[0].o).toBe('hamlet_public_view_owner');

    const rows = await asAnon(db, async tx =>
      (await tx.query<Record<string, unknown>>(`select * from public.public_properties`)).rows,
    );
    expect(rows.map(r => r.id)).toEqual([approvedId]);
    expect(rows.map(r => r.id)).not.toContain(pendingId);
    for (const c of OPTIONAL) expect(rows[0][c]).toBeNull();
    expect(rows[0]).not.toHaveProperty('review_note');
    expect(rows[0]).not.toHaveProperty('nightly_rate');
    expect(rows[0].guest_nightly_ngn).toBe(180_000);

    // Anonymous visitors still cannot read the base table.
    await expect(asAnon(db, tx => tx.query(`select id from public.properties`))).rejects.toThrow(/permission denied/i);
  });

  it('refuses to run when a required base column is missing', async () => {
    await db.exec(`alter table public.properties rename column slug to slug_tmp`);
    // the view depends on slug, so the rename keeps the view valid; the precondition must still abort
    await expect(db.exec(PROPOSAL)).rejects.toThrow(/lacks required column|differ from the reviewed projection/i);
    await db.exec('rollback'); // the proposal opened a transaction before failing; nothing was applied
    await db.exec(`alter table public.properties rename column slug_tmp to slug`);
  });
});
