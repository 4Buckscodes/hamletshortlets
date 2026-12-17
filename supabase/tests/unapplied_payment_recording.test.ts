import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

// Audit P-01: verified provider payments that cannot be applied must leave a flagged record.
describe('Unapplied provider payment recording', () => {
  let db: PGlite;
  let partnerId: string;
  let adminId: string;
  let guestId: string;
  let propertyId: string;
  let seq = 0;

  const confirm = (bookingId: string, ref: string, amount: number) =>
    asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ status: string; payment_reference: string | null; window_open: boolean }>(
        `select status, payment_reference, payment_deadline > now() as window_open
         from public.bookings where id = $1`,
        [bookingId],
      );
      const booking = rows[0];
      // Model checkout initialization only while payment is still available.
      // Expired, cancelled, and already-paid bookings must not acquire a new reference.
      if (booking?.status === 'awaiting_payment' && booking.window_open) {
        await tx.query(`select public.bind_paystack_checkout_reference($1, $2)`, [bookingId, ref]);
      }
      return tx.query(`select public.confirm_booking_payment_webhook($1, 'Paystack', $2, $3, 0, 'NGN') as r`, [
        bookingId, ref, amount,
      ]);
    });

  const record = (bookingId: string, ref: string, amount: number, currency = 'NGN') =>
    asServiceRole(db, async tx => {
      const r = await tx.query<{ r: { status: string } }>(
        `select public.record_unapplied_provider_payment($1, 'Paystack', $2, $3, $4, 'test failure note') as r`,
        [bookingId, ref, amount, currency],
      );
      return r.rows[0].r;
    });

  const unapplied = async (bookingId: string) =>
    (await db.query<{ amount: number; status: string; provider_reference: string }>(
      `select amount, status, provider_reference from public.booking_payment_records
       where booking_id = $1 and record_type = 'unapplied_payment' order by created_at`,
      [bookingId],
    )).rows;

  const auditCount = async (action: string) =>
    Number((await db.query<{ n: string }>(
      `select count(*) n from public.admin_audit_log where action = $1`, [action],
    )).rows[0].n);

  async function awaitingPaymentBooking(): Promise<string> {
    seq += 1;
    const bookingId = await asUser(db, guestId, async tx => {
      const r = await tx.query<{ id: string }>(
        `insert into public.bookings (
          reference, property_id, guest_id, check_in, check_out, guest_count,
          accommodation_subtotal, mandatory_total, hamlet_guest_fee, guest_total
        ) values ($3, $1, $2::uuid, current_date + ${10 + seq * 3}, current_date + ${12 + seq * 3},
          1, 200000, 0, 40000, 240000) returning id`,
        [propertyId, guestId, `HML-UNAPPLIED-${seq}`],
      );
      return r.rows[0].id;
    });
    await asUser(db, partnerId, tx =>
      tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [bookingId]),
    );
    return bookingId;
  }

  const expireWindow = (bookingId: string) =>
    db.query(`update public.bookings set payment_deadline = now() - interval '3 hours' where id = $1`, [bookingId]);

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    partnerId = await createTestUser(db, { email: 'u.partner@hamlet.test', fullName: 'U Partner', role: 'partner' });
    adminId = await createTestUser(db, { email: 'u.admin@hamlet.test', fullName: 'U Admin', role: 'admin' });
    guestId = await createTestUser(db, { email: 'u.guest@hamlet.test', fullName: 'U Guest', role: 'guest' });
    propertyId = await asUser(db, partnerId, async tx => {
      const r = await tx.query<{ submit_partner_property: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb)`,
        [
          JSON.stringify({
            title: 'Unapplied Test Stay', property_type: 'Apartment', area: 'Lekki',
            public_address: 'Lekki, Lagos', nightly_rate: 100000, cleaning_fee: 0,
            mandatory_charges: [], refundable_deposit: 0, bedrooms: 1, bathrooms: 1,
            capacity: 2, bed_setup: '1 Queen bed', amenities: ['Wi-Fi'],
            image_urls: ['/test.jpg'], house_rules: [],
          }),
          JSON.stringify({
            authority_basis: 'Registered property ownership and management mandate',
            submitted_role: 'Property Owner', docs: [],
          }),
        ],
      );
      return r.rows[0].submit_partner_property;
    });
    await asUser(db, adminId, tx =>
      tx.query(`select public.review_partner_property($1, 'approved', 'Unapplied payment fixture.', $2::jsonb)`, [
        propertyId,
        JSON.stringify({ ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' }),
      ]),
    );
  });

  it('refuses a late payment with a business-rule error (SQLSTATE P0001) that the webhook keys on', async () => {
    const bookingId = await awaitingPaymentBooking();
    await expireWindow(bookingId);
    const err = await confirm(bookingId, 'PSK_LATE_1', 240000).then(() => null, e => e as { code?: string });
    expect(err?.code).toBe('P0001');
  });

  it('records a late payment as a flagged unapplied payment without confirming or creating revenue rows', async () => {
    const bookingId = await awaitingPaymentBooking();
    await expireWindow(bookingId);
    await expect(confirm(bookingId, 'PSK_LATE_2', 240000)).rejects.toThrow();

    const result = await record(bookingId, 'PSK_LATE_2', 240000);
    expect(result.status).toBe('flagged_unapplied_payment');

    expect(await unapplied(bookingId)).toEqual([
      { amount: 240000, status: 'flagged', provider_reference: 'PSK_LATE_2' },
    ]);
    const other = await db.query<{ n: string }>(
      `select count(*) n from public.booking_payment_records where booking_id = $1 and record_type <> 'unapplied_payment'`,
      [bookingId],
    );
    expect(Number(other.rows[0].n)).toBe(0);
    const booking = await db.query<{ status: string; payment_reference: string | null }>(
      `select status, payment_reference from public.bookings where id = $1`, [bookingId],
    );
    expect(booking.rows[0].status).not.toBe('confirmed');
    expect(booking.rows[0].payment_reference).toBeNull();
    expect(await auditCount('payment_unapplied')).toBe(1);
  });

  it('is idempotent: a replayed webhook adds neither a second ledger row nor a second audit entry', async () => {
    const bookingId = await awaitingPaymentBooking();
    await expireWindow(bookingId);
    await record(bookingId, 'PSK_REPLAY', 240000);
    const again = await record(bookingId, 'PSK_REPLAY', 240000);
    expect(again.status).toBe('flagged_unapplied_payment');
    expect(await unapplied(bookingId)).toHaveLength(1);
    expect(await auditCount('payment_unapplied')).toBe(1);
  });

  it('records a payment that arrives for a cancelled booking', async () => {
    const bookingId = await awaitingPaymentBooking();
    await asUser(db, guestId, tx => tx.query(`select public.transition_booking($1, 'cancelled')`, [bookingId]));
    await expect(confirm(bookingId, 'PSK_CANCELLED', 240000)).rejects.toThrow();
    await record(bookingId, 'PSK_CANCELLED', 240000);
    expect(await unapplied(bookingId)).toHaveLength(1);
  });

  it('records a second payment for an already-paid booking and leaves the original confirmation intact', async () => {
    const bookingId = await awaitingPaymentBooking();
    await confirm(bookingId, 'PSK_FIRST', 240000);

    await expect(confirm(bookingId, 'PSK_SECOND', 240000)).rejects.toThrow();
    const result = await record(bookingId, 'PSK_SECOND', 240000);
    expect(result.status).toBe('flagged_unapplied_payment');
    expect((await unapplied(bookingId)).map(r => r.provider_reference)).toEqual(['PSK_SECOND']);

    const booking = await db.query<{ status: string; payment_reference: string }>(
      `select status, payment_reference from public.bookings where id = $1`, [bookingId],
    );
    expect(booking.rows[0]).toEqual({ status: 'confirmed', payment_reference: 'PSK_FIRST' });

    // Replaying the reference that really confirmed the booking is not "unapplied".
    const replay = await record(bookingId, 'PSK_FIRST', 240000);
    expect(replay.status).toBe('already_confirmed');
    expect(await unapplied(bookingId)).toHaveLength(1);
  });

  it('does not record untrustworthy input: unknown booking, foreign reference, bad currency, bad amount', async () => {
    const bookingId = await awaitingPaymentBooking();
    const otherId = await awaitingPaymentBooking();
    await confirm(otherId, 'PSK_OWNED_BY_OTHER', 240000);

    await expect(record('no-such-booking', 'PSK_X', 100)).rejects.toThrow(/not found/i);
    await expect(record(bookingId, 'PSK_OWNED_BY_OTHER', 240000)).rejects.toThrow(/already linked/i);
    await expect(record(bookingId, 'PSK_USD', 100, 'USD')).rejects.toThrow(/currency/i);
    await expect(record(bookingId, 'PSK_NEG', -1)).rejects.toThrow(/non-negative/i);
    await expect(record(bookingId, '   ', 100)).rejects.toThrow(/required/i);

    expect(await unapplied(bookingId)).toHaveLength(0);
    expect(await auditCount('payment_unapplied')).toBe(0);
  });

  it('is executable only by service_role', async () => {
    const grants = await db.query<{ role: string; can: boolean }>(`
      select r as role,
        has_function_privilege(r, 'public.record_unapplied_provider_payment(text,text,text,integer,text,text)', 'EXECUTE') as can
      from unnest(array['anon', 'authenticated', 'service_role']) r order by 1
    `);
    expect(grants.rows).toEqual([
      { role: 'anon', can: false },
      { role: 'authenticated', can: false },
      { role: 'service_role', can: true },
    ]);
  });

  it('keeps every pre-existing ledger record type valid', async () => {
    const types = await db.query<{ ok: boolean }>(`
      select pg_get_constraintdef(oid) ~ 'guest_charge' and pg_get_constraintdef(oid) ~ 'refund'
        and pg_get_constraintdef(oid) ~ 'unapplied_payment' as ok
      from pg_constraint where conname = 'booking_payment_records_type_check'
    `);
    expect(types.rows[0].ok).toBe(true);
  });
});
