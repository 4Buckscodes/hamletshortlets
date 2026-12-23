import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';
import { parseLedgerExport, paystackAdapter, reconcile } from '../../scripts/resilience/payment-reconcile-logic.mjs';

const SQL_URL = new URL('../operations/payment-reconciliation-export.sql', import.meta.url);

// The export is run against rows written by the real payment RPCs, not hand-made inserts.
describe('Payment reconciliation ledger export', () => {
  let db: PGlite;
  let exportSql: string;
  let paidBooking: { id: string; reference: string; guest_total: number };
  let lostBooking: typeof paidBooking;
  let lateBooking: typeof paidBooking;

  beforeAll(async () => {
    exportSql = await readFile(SQL_URL, 'utf8');
    db = await createMigratedTestDb();
    await resetTestData(db);
    const partnerId = await createTestUser(db, { email: 'r.partner@hamlet.test', fullName: 'R Partner', role: 'partner' });
    const adminId = await createTestUser(db, { email: 'r.admin@hamlet.test', fullName: 'R Admin', role: 'admin' });
    const guestId = await createTestUser(db, { email: 'r.guest@hamlet.test', fullName: 'R Guest', role: 'guest' });
    const propertyId = await asUser(db, partnerId, async tx => {
      const r = await tx.query<{ id: string }>(`select public.submit_partner_property($1::jsonb, $2::jsonb) as id`, [
        JSON.stringify({
          title: 'Reconciliation Test Stay', property_type: 'Apartment', area: 'Lekki',
          public_address: 'Lekki, Lagos', nightly_rate: 100000, cleaning_fee: 0,
          mandatory_charges: [], refundable_deposit: 0, bedrooms: 1, bathrooms: 1,
          capacity: 2, bed_setup: '1 Queen bed', amenities: ['Wi-Fi'],
          image_urls: ['/test.jpg'], house_rules: [],
        }),
        JSON.stringify({ authority_basis: 'Registered property ownership and management mandate', submitted_role: 'Property Owner', docs: [] }),
      ]);
      return r.rows[0].id;
    });
    await asUser(db, adminId, tx =>
      tx.query(`select public.review_partner_property($1, 'approved', 'Reconciliation fixture.', $2::jsonb)`, [
        propertyId,
        JSON.stringify({ ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' }),
      ]),
    );

    const booking = async (n: number) => {
      const id = await asUser(db, guestId, async tx => {
        const r = await tx.query<{ id: string }>(
          `insert into public.bookings (
            reference, property_id, guest_id, check_in, check_out, guest_count,
            accommodation_subtotal, mandatory_total, hamlet_guest_fee, guest_total
          ) values ($3, $1, $2::uuid, current_date + ${n * 5}, current_date + ${n * 5 + 2},
            1, 200000, 0, 40000, 240000) returning id`,
          [propertyId, guestId, `HML-RECON-${n}`],
        );
        return r.rows[0].id;
      });
      await asUser(db, partnerId, tx => tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [id]));
      const r = await db.query<typeof paidBooking>(`select id, reference, guest_total from public.bookings where id = $1`, [id]);
      return r.rows[0];
    };
    paidBooking = await booking(1);
    lostBooking = await booking(2);
    lateBooking = await booking(3);

    await asServiceRole(db, tx =>
      tx.query(`select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_OK', $2, 3600, 'NGN')`, [
        paidBooking.id, paidBooking.guest_total,
      ]),
    );
  });
  afterAll(async () => {
    await db?.close();
  });

  const exportLedger = async () => {
    const { rows } = await db.query<{ ledger: unknown[] }>(exportSql);
    expect(rows).toHaveLength(1);
    return rows[0].ledger as Record<string, unknown>[];
  };

  const charge = (reference: string, booking: typeof paidBooking) => ({
    id: reference,
    reference,
    amount: booking.guest_total * 100,
    currency: 'NGN',
    status: 'success',
    paid_at: new Date(Date.now() - 60_000).toISOString(),
    fees: 360_000,
    metadata: { booking_id: booking.id, booking_reference: booking.reference },
  });

  const compare = async (charges: ReturnType<typeof charge>[]) =>
    reconcile({
      provider: 'Paystack',
      transactions: charges.map(paystackAdapter.toTransaction),
      refunds: [],
      ledger: parseLedgerExport(await exportLedger()),
      from: new Date(Date.now() - 86_400_000).toISOString(),
      to: new Date(Date.now() + 3_600_000).toISOString(),
      now: new Date(Date.now() + 7_200_000).toISOString(),
      graceMinutes: 0,
    });

  it('is a single read-only SELECT', () => {
    const code = exportSql.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''").trim();
    expect(code).toMatch(/^select\b/i);
    expect(code.indexOf(';')).toBe(code.length - 1);
    expect(code).not.toMatch(/\b(insert|update|delete|drop|alter|create|truncate|grant)\b/i);
  });

  it('returns only the needed columns and no personal data', async () => {
    const rows = await exportLedger();
    expect(Object.keys(rows[0]).sort()).toEqual([
      'amount_naira', 'booking_id', 'booking_reference', 'created_at', 'exported_at',
      'provider', 'provider_reference', 'record_type', 'status',
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/R Guest|R Partner|hamlet\.test/);
    const charges = rows.filter(r => r.record_type === 'guest_charge');
    expect(charges).toEqual([expect.objectContaining({ provider: 'Paystack', amount_naira: paidBooking.guest_total })]);
  });

  it('is clean for a webhook-confirmed payment', async () => {
    const result = await compare([charge('PSK_OK', paidBooking)]);
    expect(result.findings).toEqual([]);
    expect(result.summary).toMatchObject({ providerChargesChecked: 1, ledgerChargesChecked: 1 });
  });

  it('finds a payment whose webhook never arrived', async () => {
    const result = await compare([charge('PSK_OK', paidBooking), charge('PSK_LOST', lostBooking)]);
    expect(result.findings).toEqual([
      expect.objectContaining({ type: 'paid_missing_from_ledger', reference: 'PSK_LOST', bookingId: lostBooking.id }),
    ]);
  });

  it('sees a resent event for a closed booking as recorded but still unresolved', async () => {
    await db.query(`update public.bookings set payment_deadline = now() - interval '3 hours' where id = $1`, [lateBooking.id]);
    await asServiceRole(db, tx =>
      tx.query(`select public.record_unapplied_provider_payment($1, 'Paystack', 'PSK_LATE', $2, 'NGN', 'late')`, [
        lateBooking.id, lateBooking.guest_total,
      ]),
    );
    const result = await compare([charge('PSK_OK', paidBooking), charge('PSK_LATE', lateBooking)]);
    expect(result.findings.map(f => f.type)).toEqual(['unresolved_flagged_payment']);
  });
});
