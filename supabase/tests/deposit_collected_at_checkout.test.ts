import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

/** One Paystack payment covers the stay and the refundable caution deposit, and neither is ever returned twice. */
const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';
const ownerId = 'bbbbbbbb-0000-4000-8000-000000000002';
const guestId = 'ffffffff-0000-4000-8000-000000000006';
const SUPABASE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME = '20261223100000_deposit_collected_at_checkout';
const STAY = 240_000; // 2 nights x 100,000 + 20%
const DEPOSIT = 50_000;

describe('caution deposit collected at checkout', () => {
  let db: PGlite;
  let seq = 0;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await createTestUser(db, { id: adminId, email: 'a@hamlet.test', fullName: 'Admin', role: 'admin' });
    await createTestUser(db, { id: ownerId, email: 'o@hamlet.test', fullName: 'Owner', role: 'partner' });
    await createTestUser(db, { id: guestId, email: 'g@hamlet.test', fullName: 'Guest', role: 'guest' });
  });

  async function awaitingPayment(deposit = DEPOSIT) {
    const propertyId = await asUser(db, ownerId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title: `Deposit Residence ${seq + 1}`,
            property_type: 'Apartment',
            area: 'Surulere',
            public_address: '9 Plain Street, Surulere, Lagos',
            nightly_rate: 100_000,
            cleaning_fee: 0,
            mandatory_charges: [],
            refundable_deposit: deposit,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 queen beds',
            amenities: ['Wifi'],
            image_urls: ['https://images.example/t.jpg'],
            house_rules: ['No parties'],
          }),
          JSON.stringify({
            authority_basis: 'Registered owner — title deed verified',
            submitted_role: 'Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return rows[0].id;
    });
    await asUser(db, adminId, tx =>
      tx.query(
        `select public.review_partner_property($1, 'approved', 'Verified ownership, ID, authority, and inspection.', $2::jsonb)`,
        [
          propertyId,
          JSON.stringify({ ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' }),
        ],
      ),
    );
    seq += 1;
    const id = await asUser(db, guestId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.bookings (reference, property_id, guest_id, check_in, check_out, guest_count)
         values ($1, $2, $3::uuid, current_date + 4, current_date + 6, 2) returning id`,
        [`HML-DEP-${seq}`, propertyId, guestId],
      );
      return rows[0].id;
    });
    await asUser(db, ownerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [id]));
    return id;
  }

  const pay = (id: string, amount: number, ref = `PSK_DEP_${seq}`) =>
    asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ r: { status: string; variance: number } }>(
        `select public.confirm_booking_payment_webhook($1, 'Paystack', $2, $3, 0, 'NGN') as r`,
        [id, ref, amount],
      );
      return rows[0].r;
    });
  const cancel = (id: string) =>
    asUser(db, adminId, tx => tx.query(`select public.transition_booking($1, 'cancelled', 'Guest cancelled the stay.')`, [id]));
  const refund = (id: string, amount: number, ref = `RFD_${seq}`) =>
    asUser(db, adminId, tx =>
      tx.query(`select public.record_booking_refund($1, $2, $3, 'Refund after cancellation')`, [id, amount, ref]),
    );
  const returnDeposit = (id: string, amount = DEPOSIT) =>
    asUser(db, adminId, tx =>
      tx.query(`select public.transition_caution_deposit($1, 'refund_completed', 0, $2, 'Clean check-out', null, $3)`, [
        id, amount, `CD_${seq}`,
      ]),
    );
  const deposit = async (id: string) =>
    (
      await db.query<{ status: string; refunded_amount_ngn: number; refund_reference: string | null }>(
        `select status, refunded_amount_ngn, refund_reference from public.booking_caution_deposits where booking_id = $1`,
        [id],
      )
    ).rows[0];
  const bookingStatus = async (id: string) =>
    (await db.query<{ status: string }>(`select status from public.bookings where id = $1`, [id])).rows[0].status;
  const ledger = async (id: string) =>
    Object.fromEntries(
      (
        await db.query<{ record_type: string; amount: number }>(
          `select record_type, amount from public.booking_payment_records where booking_id = $1`,
          [id],
        )
      ).rows.map(r => [r.record_type, r.amount]),
    );

  it('confirms on stay plus deposit, and records the deposit apart from owner money and fees', async () => {
    const id = await awaitingPayment();
    expect(await pay(id, STAY + DEPOSIT)).toMatchObject({ status: 'confirmed', variance: 0 });
    expect(await ledger(id)).toMatchObject({
      guest_charge: STAY + DEPOSIT,
      accommodation_revenue: 200_000,
      guest_service_fee: 40_000,
      deposit_hold: DEPOSIT,
    });
    expect((await deposit(id)).status).toBe('received');
    expect(await pay(id, STAY + DEPOSIT)).toMatchObject({ status: 'already_confirmed' });
  });

  it('holds a payment that covers only the stay, and never marks the deposit as received', async () => {
    const id = await awaitingPayment();
    expect(await pay(id, STAY)).toMatchObject({ status: 'flagged_underpayment', variance: -DEPOSIT });
    expect(await bookingStatus(id)).toBe('awaiting_payment');
    expect((await deposit(id)).status).toBe('due');
  });

  it('leaves stays without a deposit unchanged', async () => {
    const id = await awaitingPayment(0);
    expect(await pay(id, STAY)).toMatchObject({ status: 'confirmed', variance: 0 });
    expect(await ledger(id)).not.toHaveProperty('deposit_hold');
  });

  it('closes the deposit record when a refund returns everything, and refuses to return it again', async () => {
    const id = await awaitingPayment();
    await pay(id, STAY + DEPOSIT);
    await cancel(id);
    await refund(id, STAY + DEPOSIT);
    expect(await deposit(id)).toEqual({
      status: 'refund_completed', refunded_amount_ngn: DEPOSIT, refund_reference: `RFD_${seq}`,
    });
    await refund(id, STAY + DEPOSIT); // same reference: no second record
    await expect(returnDeposit(id)).rejects.toThrow(/more than the 290000 NGN/);
  });

  it('allows the stay and the deposit to be refunded separately, but not the deposit twice', async () => {
    const id = await awaitingPayment();
    await pay(id, STAY + DEPOSIT);
    await cancel(id);
    await returnDeposit(id);
    await expect(refund(id, STAY + DEPOSIT)).rejects.toThrow(/more than the 290000 NGN/);
    expect(await bookingStatus(id)).toBe('cancelled');
    await refund(id, STAY);
    expect(await bookingStatus(id)).toBe('refunded');
  });

  it('does not let clients call the refund guard', async () => {
    const { rows } = await db.query<{ anon: boolean; auth: boolean }>(
      `select has_function_privilege('anon', 'public.guard_booking_money_returned()', 'execute') as anon,
              has_function_privilege('authenticated', 'public.guard_booking_money_returned()', 'execute') as auth`,
    );
    expect(rows[0]).toEqual({ anon: false, auth: false });
  });

  it('can be rolled back and applied again', async () => {
    await db.exec(readFileSync(path.join(SUPABASE_DIR, `rollbacks/${NAME}.rollback.sql`), 'utf8'));
    const before = await awaitingPayment();
    expect(await pay(before, STAY)).toMatchObject({ status: 'confirmed', variance: 0 });
    await db.exec(readFileSync(path.join(SUPABASE_DIR, `migrations/${NAME}.sql`), 'utf8'));
    const after = await awaitingPayment();
    expect(await pay(after, STAY)).toMatchObject({ status: 'flagged_underpayment' });
  });
});
