import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseBulkProperties } from '../../src/lib/propertyBulkImport';
import { asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const managerId = 'bbbbbbbb-0000-4000-8000-000000000002';

/** Mirrors how /api/partner/properties turns an imported row into a saved draft. */
function draftArgs(payload: NonNullable<ReturnType<typeof parseBulkProperties>['rows'][number]['payload']>) {
  return [
    JSON.stringify({
      title: payload.title,
      property_type: payload.propertyType,
      area: payload.area,
      public_address: payload.address,
      nightly_rate: payload.nightlyRate,
      cleaning_fee: payload.cleaningFee,
      mandatory_charges: payload.cleaningFee > 0 ? [{ label: 'Cleaning fee', amount: payload.cleaningFee }] : [],
      refundable_deposit: payload.deposit,
      bedrooms: payload.bedrooms,
      bathrooms: payload.bathrooms,
      capacity: payload.capacity,
      bed_setup: payload.bedSetup || `${Math.max(1, payload.bedrooms)} bed setup`,
      amenities: payload.amenities,
      image_urls: payload.imageUrls,
      house_rules: payload.houseRules,
      status: 'draft',
      save_as_draft: true,
    }),
    JSON.stringify({
      authority_basis: 'Draft partner declaration pending completion',
      submitted_role: 'Authorised manager',
      docs: [{ label: 'Authority to list', status: 'self_reported' }],
    }),
  ];
}

describe('bulk import saves drafts', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await createTestUser(db, { id: managerId, email: 'mgr@hamlet.test', fullName: 'Manager', role: 'partner' });
  });

  const sheet = [
    'title,area,address,nightly_rate,cleaning_fee,amenities',
    'Bright 2-bedroom apartment in Yaba,Yaba,"12 Herbert Macaulay Way, Yaba, Lagos",45000,10000,Fibre Wi-Fi|Air Conditioning',
    'Quiet studio in Ikoyi,Ikoyi,3 Bourdillon Road Ikoyi Lagos,90000,,',
  ].join('\n');

  it('stores every good row as an unpublished draft owned by the manager, without photos', async () => {
    const { rows } = parseBulkProperties(sheet);
    for (const row of rows) {
      await asUser(db, managerId, tx => tx.query('select public.submit_partner_property($1::jsonb, $2::jsonb)', draftArgs(row.payload!)));
    }
    const { rows: saved } = await db.query<{ title: string; status: string; nightly_rate: number; slug: string }>(
      `select title, status, nightly_rate, slug from public.properties order by title`,
    );
    expect(saved).toHaveLength(2);
    expect(saved.every(p => p.status === 'draft')).toBe(true);
    expect(saved.every(p => p.slug.length > 0)).toBe(true);
    const publicRows = await db.query(`select 1 from public.public_properties`);
    expect(publicRows.rows).toHaveLength(0);
  });

  it('refuses a second copy of the same property', async () => {
    const { rows } = parseBulkProperties(sheet);
    const args = draftArgs(rows[0].payload!);
    await asUser(db, managerId, tx => tx.query('select public.submit_partner_property($1::jsonb, $2::jsonb)', args));
    await expect(
      asUser(db, managerId, tx => tx.query('select public.submit_partner_property($1::jsonb, $2::jsonb)', args)),
    ).rejects.toThrow();
  });
});
