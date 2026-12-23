import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asAnon,
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

const VERIFIED_ALL = {
  ownership: 'verified',
  identity: 'verified',
  authority: 'verified',
  inspection: 'verified',
};

describe('Paystack checkout-reference migration (additive step, trigger proposal not applied)', () => {
  let db: PGlite;
  let adminId: string;
  let partnerId: string;
  let guestId: string;
  let propertyId: string;
  let baseDate: string;
  let bookingSequence: number;

  const addDays = (isoDate: string, days: number) => {
    const date = new Date(`${isoDate}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

  async function createAwaitingPaymentBooking() {
    bookingSequence += 1;
    const checkIn = addDays(baseDate, 8 + bookingSequence * 4);
    const checkOut = addDays(baseDate, 10 + bookingSequence * 4);
    const created = await asUser(db, guestId, async tx => {
      const result = await tx.query<{ id: string; reference: string; guest_total: number }>(
        `insert into public.bookings (
          reference, property_id, guest_id, check_in, check_out, guest_count,
          accommodation_subtotal, hamlet_guest_fee, guest_total
        ) values ($1, $2, $3::uuid, $4::date, $5::date, 2, 999999, 999999, 999999)
        returning id, reference, guest_total`,
        [`HML-REF-PROPOSAL-${bookingSequence}`, propertyId, guestId, checkIn, checkOut],
      );
      return result.rows[0];
    });

    await asUser(db, partnerId, tx =>
      tx.query(`select public.transition_booking($1, 'awaiting_payment', 'Ready for checkout')`, [created.id]),
    );

    return created;
  }

  async function bind(bookingId: string, providerReference: string) {
    return asServiceRole(db, async tx => {
      const result = await tx.query<{ result: { ok: boolean; booking_id: string; provider_reference: string } }>(
        'select public.bind_paystack_checkout_reference($1, $2) as result',
        [bookingId, providerReference],
      );
      return result.rows[0].result;
    });
  }

  async function verify(bookingId: string, providerReference: string) {
    return asServiceRole(db, async tx => {
      const result = await tx.query<{ valid: boolean }>(
        'select public.verify_paystack_checkout_reference($1, $2) as valid',
        [bookingId, providerReference],
      );
      return result.rows[0].valid;
    });
  }

  beforeAll(async () => {
    db = await createMigratedTestDb();
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    bookingSequence = 0;
    baseDate = (await db.query<{ today: string }>('select current_date::text as today')).rows[0].today;
    adminId = await createTestUser(db, {
      email: 'paystack-reference-admin@hamlet.test',
      fullName: 'Paystack Reference Admin',
      role: 'admin',
    });
    partnerId = await createTestUser(db, {
      email: 'paystack-reference-partner@hamlet.test',
      fullName: 'Paystack Reference Partner',
      role: 'partner',
    });
    guestId = await createTestUser(db, {
      email: 'paystack-reference-guest@hamlet.test',
      fullName: 'Paystack Reference Guest',
      role: 'guest',
    });

    propertyId = await asUser(db, partnerId, async tx => {
      const result = await tx.query<{ id: string }>(
        'select public.submit_partner_property($1::jsonb, $2::jsonb) as id',
        [
          JSON.stringify({
            title: 'Paystack Reference Test Stay',
            property_type: 'Serviced apartment',
            area: 'Victoria Island',
            public_address: '21 Kofo Abayomi Street, Victoria Island',
            nightly_rate: 100_000,
            cleaning_fee: 20_000,
            mandatory_charges: [{ label: 'Cleaning & turnover (mandatory)', amount: 20_000 }],
            refundable_deposit: 80_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 King beds',
            amenities: ['24/7 Power', 'Wi-Fi'],
            image_urls: ['/images/prop/living-1.jpg'],
            house_rules: ['No smoking indoors'],
          }),
          JSON.stringify({
            authority_basis: 'Test-only verified property mandate',
            submitted_role: 'Property Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return result.rows[0].id;
    });

    await asUser(db, adminId, tx =>
      tx.query(`select public.review_partner_property($1, 'approved', 'Isolated test fixture.', $2::jsonb)`, [
        propertyId,
        JSON.stringify(VERIFIED_ALL),
      ]),
    );
  });

  it('binds, verifies and replays a reference without the trigger proposal', async () => {
    const booking = await createAwaitingPaymentBooking();
    expect(await verify(booking.id, 'PSK-MIG-1')).toBe(false);
    expect(await bind(booking.id, 'PSK-MIG-1')).toMatchObject({ ok: true, booking_id: booking.id, provider_reference: 'PSK-MIG-1' });
    expect(await bind(booking.id, 'PSK-MIG-1')).toMatchObject({ ok: true });
    expect(await verify(booking.id, 'PSK-MIG-1')).toBe(true);
    expect(await verify(booking.reference, 'PSK-MIG-1')).toBe(true);
    expect(await verify(booking.id, 'PSK-OTHER')).toBe(false);
  });

  it('refuses a reference already bound to a different booking', async () => {
    const first = await createAwaitingPaymentBooking();
    const second = await createAwaitingPaymentBooking();
    await bind(first.id, 'PSK-MIG-SHARED');
    await expect(bind(second.id, 'PSK-MIG-SHARED')).rejects.toThrow(/already bound to another booking/i);
    expect(await verify(second.id, 'PSK-MIG-SHARED')).toBe(false);
  });

  it('does not change existing confirmation: an unbound Paystack confirmation still works until the trigger proposal is applied', async () => {
    const booking = await createAwaitingPaymentBooking();
    await asServiceRole(db, tx =>
      tx.query(`select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK-UNBOUND', $2::integer + (select refundable_deposit from public.bookings where id = $1), 0, 'NGN')`, [booking.id, booking.guest_total]),
    );
    const { rows } = await db.query<{ status: string }>(`select status from public.bookings where id = $1`, [booking.id]);
    expect(rows[0].status).toBe('confirmed');
  });

  it('keeps the bindings and both functions away from client roles', async () => {
    const booking = await createAwaitingPaymentBooking();
    await expect(asAnon(db, tx => tx.query('select public.verify_paystack_checkout_reference($1, $2)', [booking.id, 'x']))).rejects.toThrow(/permission denied/i);
    await expect(asUser(db, guestId, tx => tx.query('select public.bind_paystack_checkout_reference($1, $2)', [booking.id, 'x']))).rejects.toThrow(/permission denied/i);
    await expect(asUser(db, guestId, tx => tx.query('select * from public.paystack_checkout_references'))).rejects.toThrow(/permission denied/i);
  });
});
