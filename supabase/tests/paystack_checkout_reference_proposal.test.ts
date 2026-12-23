import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asAnon,
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROPOSAL_PATH = path.resolve(
  __dirname,
  '../operations/proposals/paystack_checkout_reference_binding.sql',
);
const VERIFIED_ALL = {
  ownership: 'verified',
  identity: 'verified',
  authority: 'verified',
  inspection: 'verified',
};

describe('isolated Paystack checkout-reference migration proposal', () => {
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
    await db.exec(await readFile(PROPOSAL_PATH, 'utf8'));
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

  it('binds a reference idempotently and verifies only the matching booking/reference pair', async () => {
    const booking = await createAwaitingPaymentBooking();
    expect(await verify(booking.id, 'PSK_PROPOSAL_1')).toBe(false);

    const first = await bind(booking.id, ' PSK_PROPOSAL_1 ');
    const replay = await bind(booking.id, 'PSK_PROPOSAL_1');

    expect(first).toMatchObject({ ok: true, booking_id: booking.id, provider_reference: 'PSK_PROPOSAL_1' });
    expect(replay).toEqual(first);
    expect(await verify(booking.id, 'PSK_PROPOSAL_1')).toBe(true);
    expect(await verify(booking.reference, 'PSK_PROPOSAL_1')).toBe(true);
    expect(await verify(booking.id, 'PSK_OTHER_BOOKING')).toBe(false);
  });

  it('refuses a provider reference already bound to a different booking', async () => {
    const firstBooking = await createAwaitingPaymentBooking();
    const secondBooking = await createAwaitingPaymentBooking();
    await bind(firstBooking.id, 'PSK_GLOBAL_UNIQUE_1');

    await expect(bind(secondBooking.id, 'PSK_GLOBAL_UNIQUE_1')).rejects.toThrow(/already bound to another booking/i);
    expect(await verify(secondBooking.id, 'PSK_GLOBAL_UNIQUE_1')).toBe(false);
  });

  it('blocks an unbound direct Paystack confirmation at the bookings table boundary', async () => {
    const booking = await createAwaitingPaymentBooking();

    await expect(
      asServiceRole(db, tx =>
        tx.query(
          `select public.confirm_booking_payment_webhook($1, 'Paystack', $2, $3::integer + (select refundable_deposit from public.bookings where id = $1), 0, 'NGN')`,
          [booking.id, 'PSK_UNBOUND_1', booking.guest_total],
        ),
      ),
    ).rejects.toThrow(/previously bound checkout reference/i);

    const state = await db.query<{ status: string; payment_reference: string | null }>(
      'select status, payment_reference from public.bookings where id = $1',
      [booking.id],
    );
    expect(state.rows[0]).toEqual({ status: 'awaiting_payment', payment_reference: null });
  });

  it('allows confirmation only after the exact checkout reference is bound', async () => {
    const booking = await createAwaitingPaymentBooking();
    await bind(booking.id, 'PSK_BOUND_CONFIRM_1');

    const confirmation = await asServiceRole(db, async tx => {
      const result = await tx.query<{ result: { status: string; booking_id: string } }>(
        `select public.confirm_booking_payment_webhook($1, 'Paystack', $2, $3::integer + (select refundable_deposit from public.bookings where id = $1), 0, 'NGN') as result`,
        [booking.id, 'PSK_BOUND_CONFIRM_1', booking.guest_total],
      );
      return result.rows[0].result;
    });

    expect(confirmation).toMatchObject({ status: 'confirmed', booking_id: booking.id });
    const state = await db.query<{ status: string; payment_reference: string; payment_provider: string }>(
      'select status, payment_reference, payment_provider from public.bookings where id = $1',
      [booking.id],
    );
    expect(state.rows[0]).toEqual({
      status: 'confirmed',
      payment_reference: 'PSK_BOUND_CONFIRM_1',
      payment_provider: 'Paystack',
    });

    await expect(
      asServiceRole(db, tx =>
        tx.query('UPDATE public.bookings SET payment_reference = $2 WHERE id = $1', [
          booking.id,
          'PSK_TAMPERED_AFTER_CONFIRMATION',
        ]),
      ),
    ).rejects.toThrow(/confirmed Paystack payment reference is immutable/i);
  });

  it('denies API roles direct access to bindings and their server-only RPCs', async () => {
    const bindingPrivileges = await db.query<{ role: string; can_execute: boolean }>(`
      select role_name as role,
        has_function_privilege(role_name, 'public.bind_paystack_checkout_reference(text,text)', 'EXECUTE') as can_execute
      from unnest(array['anon','authenticated','service_role']) as role_name
    `);
    expect(Object.fromEntries(bindingPrivileges.rows.map(row => [row.role, row.can_execute]))).toEqual({
      anon: false,
      authenticated: false,
      service_role: true,
    });

    // Clients can never read the bindings; only the server-side role (and the definer functions) can.
    for (const asRole of [asAnon, (d: PGlite, fn: (tx: Parameters<typeof asAnon>[1] extends (t: infer T) => unknown ? T : never) => Promise<unknown>) => asUser(d, guestId, fn)]) {
      await expect(
        asRole(db, tx => tx.query('select * from public.paystack_checkout_references')),
      ).rejects.toThrow(/permission denied/i);
    }
    await expect(
      asServiceRole(db, tx => tx.query('select * from public.paystack_checkout_references')),
    ).resolves.toBeDefined();
  });
});
