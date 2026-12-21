import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asFixtureOwner,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

describe('Stay File host sections', () => {
  let db: PGlite;
  let partnerId: string;
  let otherPartnerId: string;
  let guestId: string;
  let otherGuestId: string;
  let adminId: string;
  let bookingId: string;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await db.query('delete from public.area_guide_places');
    partnerId = await createTestUser(db, { email: 'sf-p@example.com', fullName: 'SF Partner', role: 'partner' });
    otherPartnerId = await createTestUser(db, { email: 'sf-o@example.com', fullName: 'Other Partner', role: 'partner' });
    guestId = await createTestUser(db, { email: 'sf-g@example.com', fullName: 'SF Guest', role: 'guest' });
    otherGuestId = await createTestUser(db, { email: 'sf-g2@example.com', fullName: 'Other Guest', role: 'guest' });
    adminId = await createTestUser(db, { email: 'sf-a@example.com', fullName: 'SF Admin', role: 'admin' });
    await asFixtureOwner(db, partnerId, tx =>
      tx.query(
        `insert into public.properties (
           id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
           refundable_deposit, bedrooms, bathrooms, capacity, bed_setup, amenities,
           image_urls, house_rules, status
         ) values (
           'sf-1', 'Akoka Apartment', 'Apartment', 'Akoka, Yaba',
           '14 Mafowuku Street', 48000, 0, 50000, 1, 1, 2, '1 queen',
           '{}', '{"https://img.example.test/a.jpg"}', '{"No smoking indoors","No parties"}', 'submitted'
         )`,
      ),
    );
    await db.query(`update public.properties set status = 'approved' where id = 'sf-1'`);
    bookingId = await asFixtureOwner(db, guestId, async tx => {
      const res = await tx.query<{ id: string }>(
        `insert into public.bookings (
           reference, property_id, guest_id, check_in, check_out, guest_count,
           accommodation_subtotal, mandatory_total, hamlet_guest_fee, guest_total, refundable_deposit, status
         ) values ('HM-SF-0001', 'sf-1', $1::uuid, current_date + 5, current_date + 8, 2, 144000, 0, 0, 144000, 50000, 'requested')
         returning id`,
        [guestId],
      );
      return res.rows[0].id;
    });
    await db.query(`update public.bookings set status = 'confirmed' where id = $1`, [bookingId]);
  });

  const essentials = [
    { key: 'power', headline: 'Grid, inverter', note: 'Inverter carries lights and fans.', status: 'warn', status_label: 'Mostly steady' },
    { key: 'water', headline: 'Borehole', note: '', status: null, status_label: null },
  ];

  const save = (userId: string, ess: unknown = essentials, quirks: string[] = ['Pump runs at 6 am'], ok = true) =>
    asUser(db, userId, tx =>
      tx.query(`select public.save_property_stay_file('sf-1', $1::jsonb, $2, $3)`, [JSON.stringify(ess), quirks, ok]),
    );

  const read = (userId: string, ref = bookingId) =>
    asUser(db, userId, async tx => {
      const res = await tx.query<{ r: Record<string, unknown> }>(
        `select public.get_guest_booking_stay_file($1) as r`,
        [ref],
      );
      return res.rows[0].r as {
        house_rules: string[];
        essentials: Array<{ key: string }>;
        quirks: string[];
        signed_off_at: string | null;
        places: Array<{ name: string }>;
      };
    });

  it('lets the managing partner sign off, records who and when, and audits it', async () => {
    await save(partnerId);
    const { rows } = await db.query<{ signed_off_by: string; signed_off_at: string | null; quirks: string[] }>(
      `select signed_off_by, signed_off_at, quirks from public.property_stay_file where property_id = 'sf-1'`,
    );
    expect(rows[0].signed_off_by).toBe(partnerId);
    expect(rows[0].signed_off_at).not.toBeNull();
    expect(rows[0].quirks).toEqual(['Pump runs at 6 am']);
    const log = await db.query(`select 1 from public.admin_audit_log where action = 'property_stay_file_signoff'`);
    expect(log.rows).toHaveLength(1);
  });

  it('refuses without the accuracy confirmation, for other partners, and for bad input', async () => {
    await expect(save(partnerId, essentials, [], false)).rejects.toThrow(/accurate/);
    await expect(save(otherPartnerId)).rejects.toThrow(/cannot manage/);
    await expect(save(guestId)).rejects.toThrow(/Only partners/);
    await expect(save(partnerId, [{ key: 'pool', headline: 'x', note: '' }])).rejects.toThrow(/Unknown essential/);
    await expect(
      save(partnerId, [{ key: 'power', headline: 'a', note: '' }, { key: 'power', headline: 'b', note: '' }]),
    ).rejects.toThrow(/only once/);
    await expect(
      save(partnerId, [{ key: 'power', headline: 'a', note: '', status: 'ok', status_label: '' }]),
    ).rejects.toThrow(/status and a short word/);
    await expect(save(partnerId, essentials, ['1', '2', '3', '4', '5', '6', '7'])).rejects.toThrow(/at most 6/);
  });

  it('gives the guest house rules always, and essentials only after a sign-off', async () => {
    const before = await read(guestId);
    expect(before.house_rules).toEqual(['No smoking indoors', 'No parties']);
    expect(before.essentials).toEqual([]);
    expect(before.signed_off_at).toBeNull();

    await save(partnerId);
    const after = await read(guestId, 'HM-SF-0001');
    expect(after.essentials.map(e => e.key)).toEqual(['power', 'water']);
    expect(after.quirks).toEqual(['Pump runs at 6 am']);
    expect(after.signed_off_at).not.toBeNull();
  });

  it('refuses other guests and bookings that are not confirmed', async () => {
    await expect(read(otherGuestId)).rejects.toThrow(/not found/);
    await db.query(`update public.bookings set status = 'awaiting_payment' where id = $1`, [bookingId]);
    await expect(read(guestId)).rejects.toThrow(/confirmed/);
  });

  it('keeps raw tables closed to guests and lets only admins curate places', async () => {
    await save(partnerId);
    const guestRows = await asUser(db, guestId, tx => tx.query(`select * from public.property_stay_file`));
    expect(guestRows.rows).toHaveLength(0);
    const partnerRows = await asUser(db, partnerId, tx => tx.query(`select * from public.property_stay_file`));
    expect(partnerRows.rows).toHaveLength(1);
    const otherRows = await asUser(db, otherPartnerId, tx => tx.query(`select * from public.property_stay_file`));
    expect(otherRows.rows).toHaveLength(0);

    const add = (userId: string) =>
      asUser(db, userId, tx =>
        tx.query(
          `select public.admin_save_area_place(null, 'Akoka, Yaba', 'eat', 'Mama Cass', 'Big portions', '10 min by car', 1, true)`,
        ),
      );
    await expect(add(partnerId)).rejects.toThrow(/administrators/);
    await add(adminId);
    const guest = await read(guestId);
    expect(guest.places.map(p => p.name)).toEqual(['Mama Cass']);
  });
});
