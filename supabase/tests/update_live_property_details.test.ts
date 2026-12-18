import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asFixtureOwner,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

describe('Partner edits of live listings', () => {
  let db: PGlite;
  let partnerId: string;
  let otherPartnerId: string;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    partnerId = await createTestUser(db, { email: 'live-p@example.com', fullName: 'Live Partner', role: 'partner' });
    otherPartnerId = await createTestUser(db, { email: 'live-o@example.com', fullName: 'Other Partner', role: 'partner' });
    await asFixtureOwner(db, partnerId, tx =>
      tx.query(
        `insert into public.properties (
           id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
           refundable_deposit, bedrooms, bathrooms, capacity, bed_setup, amenities,
           image_urls, house_rules, status
         ) values (
           'live-1', 'Ikate Garden Apartment', 'Apartment', 'Lekki Phase 1',
           '12 Admiralty Way, Lekki Phase 1', 90000, 15000, 50000, 2, 2, 4, '1 queen',
           '{"Fibre Wi-Fi"}', '{"https://img.example.test/a.jpg"}', '{"No smoking"}', 'submitted'
         )`,
      ),
    );
    await db.query(`update public.properties set status = 'approved' where id = 'live-1'`);
  });

  const update = (userId: string, overrides: Partial<Record<string, unknown>> = {}) =>
    asUser(db, userId, async tx => {
      const a = {
        rate: 110000,
        clean: 20000,
        dep: 60000,
        bed: '1 queen, 1 sofa bed',
        amen: ['Fibre Wi-Fi', 'Smart TV'],
        rules: ['No smoking', 'No parties'],
        imgs: ['https://img.example.test/a.jpg', 'https://img.example.test/b.jpg'],
        ...overrides,
      };
      await tx.query(
        `select public.update_live_property_details('live-1', $1, $2, $3, $4, $5, $6, $7, null, null)`,
        [a.rate, a.clean, a.dep, a.bed, a.amen, a.rules, a.imgs],
      );
    });

  it('lets the partner change price, fees, photos and details on an approved listing and audits it', async () => {
    await update(partnerId);
    const { rows } = await db.query<{ nightly_rate: number; image_urls: string[]; status: string; title: string }>(
      `select nightly_rate, image_urls, status, title from public.properties where id = 'live-1'`,
    );
    expect(rows[0].nightly_rate).toBe(110000);
    expect(rows[0].image_urls).toHaveLength(2);
    expect(rows[0].status).toBe('approved');
    expect(rows[0].title).toBe('Ikate Garden Apartment');
    const log = await db.query<{ detail: string }>(
      `select detail from public.admin_audit_log where action = 'property_live_update'`,
    );
    expect(log.rows[0].detail).toContain('price 90000→110000');
  });

  it('works on paused listings and refuses drafts', async () => {
    await db.query(`update public.properties set status = 'paused' where id = 'live-1'`);
    await update(partnerId);
    await db.query(`update public.properties set status = 'draft' where id = 'live-1'`);
    await expect(update(partnerId)).rejects.toThrow(/live or paused/i);
  });

  it("refuses another partner's listing", async () => {
    await expect(update(otherPartnerId)).rejects.toThrow(/cannot manage/i);
  });

  it('validates price, photos and limits', async () => {
    await expect(update(partnerId, { rate: 500 })).rejects.toThrow(/at least/i);
    await expect(update(partnerId, { imgs: [] })).rejects.toThrow(/at least 1 photo/i);
    await expect(
      update(partnerId, { imgs: Array.from({ length: 13 }, (_, i) => `https://img.example.test/${i}.jpg`) }),
    ).rejects.toThrow(/limit/i);
  });
});
