import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  computePaystackHmacSha512,
  handlePaystackWebhook,
  type ConfirmWebhookParams,
  type ConfirmWebhookResult,
} from '../functions/paystack-webhook/handler';
import {
  asAnon,
  asFixtureOwner,
  asServiceRole,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb';

interface LedgerRow {
  id: string;
  booking_id: string;
  record_type: string;
  amount: number;
  provider_reference: string | null;
  status: string;
  description: string;
  variance: number;
  note: string | null;
  operator_name: string;
}

const VERIFIED_ALL = {
  ownership: 'verified',
  identity: 'verified',
  authority: 'verified',
  inspection: 'verified',
};

const TEST_WEBHOOK_SECRET = 'sk_test_hamlet_pilot_secret_2026';

describe('HAMLET Release 1 — duplicates, verified payments/ledger, refunds, issues & assignments', () => {
  let db: PGlite;
  let adminId: string;
  let ownerPartnerId: string;
  let cohostPartnerId: string;
  let guestId: string;
  let approvedPropertyId: string;
  let baseDateIso: string;

  const addDays = (isoDate: string, days: number): string => {
    const d = new Date(`${isoDate}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  async function submitPropertyAs(
    partnerUserId: string,
    overrides: Partial<{ title: string; area: string; publicAddress: string }> = {},
  ): Promise<string> {
    return asUser(db, partnerUserId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title: overrides.title ?? 'The Meridian 2-Bed Sky Flat',
            property_type: 'Serviced apartment',
            area: overrides.area ?? 'Victoria Island',
            public_address: overrides.publicAddress ?? '21 Kofo Abayomi Street, Victoria Island',
            nightly_rate: 100_000,
            cleaning_fee: 20_000,
            mandatory_charges: [{ label: 'Cleaning & turnover (mandatory)', amount: 20_000 }],
            refundable_deposit: 80_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 King beds',
            amenities: ['24/7 Power', 'Wifi'],
            image_urls: ['/images/prop/living-1.jpg'],
            house_rules: ['No smoking'],
          }),
          JSON.stringify({
            authority_basis: 'Registered title deed and owner listing mandate',
            submitted_role: 'Property Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return rows[0].id;
    });
  }

  async function createAcceptedBooking(
    reference = 'HML-PAY-0001',
    nights = 2,
  ): Promise<{ id: string; reference: string; guestTotal: number; deposit: number; subtotal: number }> {
    const checkIn = addDays(baseDateIso, 8);
    const checkOut = addDays(baseDateIso, 8 + nights);

    const created = await asUser(db, guestId, async tx => {
      // Deliberately submit forged client pricing; the BEFORE INSERT trigger must replace it with the approved listing's quote.
      const { rows } = await tx.query<{
        id: string;
        reference: string;
        guest_total: number;
        hamlet_guest_fee: number;
        refundable_deposit: number;
        accommodation_subtotal: number;
      }>(
        `insert into public.bookings (
           reference, property_id, guest_id, check_in, check_out, guest_count,
           accommodation_subtotal, hamlet_guest_fee, guest_total
         ) values ($1, $2, $3::uuid, $4::date, $5::date, 2, 999999, 999999, 999999)
         returning id, reference, guest_total, hamlet_guest_fee, refundable_deposit, accommodation_subtotal`,
        [reference, approvedPropertyId, guestId, checkIn, checkOut],
      );
      const booking = rows[0];
      // The deliberately forged amounts must be replaced by the database quote.
      expect(booking.accommodation_subtotal).not.toBe(999999);
      expect(booking.guest_total).not.toBe(999999);
      expect(booking.hamlet_guest_fee).toBe(Math.round(booking.accommodation_subtotal * 0.2));
      return booking;
    });

    await asUser(db, ownerPartnerId, tx =>
      tx.query(`select public.transition_booking($1, 'awaiting_payment', 'Ready for guest')`, [
        created.id,
      ]),
    );

    return {
      id: created.id,
      reference: created.reference,
      guestTotal: created.guest_total,
      deposit: created.refundable_deposit,
      subtotal: created.accommodation_subtotal,
    };
  }

  async function sendWebhookRequest(bodyObj: Record<string, unknown>, secret = TEST_WEBHOOK_SECRET, overrideSignature?: string): Promise<Response> {
    const rawBody = JSON.stringify(bodyObj);
    const signature = overrideSignature ?? (await computePaystackHmacSha512(rawBody, secret));

    // A real checkout initialization binds the provider reference before Paystack can call back.
    // Valid-signature test cases model that preceding step; forged signatures must not bind anything.
    if (!overrideSignature) {
      const data = bodyObj.data as { reference?: string; metadata?: { booking_id?: string } } | undefined;
      if (data?.reference && data.metadata?.booking_id) {
        await asServiceRole(db, async tx => {
          const { rows } = await tx.query<{ status: string; payment_reference: string | null }>(
            `select status, payment_reference from public.bookings where id = $1`,
            [data.metadata!.booking_id],
          );
          const booking = rows[0];
          if (booking?.status === 'awaiting_payment') {
            await tx.query(
              `select public.bind_paystack_checkout_reference($1, $2)`,
              [data.metadata!.booking_id, data.reference],
            );
          }
          // A distinct callback for an already-paid booking represents a second
          // provider charge, not a new valid checkout. Leave it unbound so the
          // webhook records it for reconciliation instead of applying it twice.
        });
      }
    }

    const req = new Request('https://hamlet.test/functions/v1/paystack-webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-paystack-signature': signature,
      },
      body: rawBody,
    });

    return handlePaystackWebhook(req, {
      paystackSecretKey: TEST_WEBHOOK_SECRET,
      confirmPaymentRpc: async (params: ConfirmWebhookParams) => {
        try {
          const data = await asServiceRole(db, async tx => {
            const { rows } = await tx.query<{ result: ConfirmWebhookResult }>(
              `select public.confirm_booking_payment_webhook($1, $2, $3, $4, $5, $6) as result`,
              [
                params.target_booking_id,
                params.provider_name,
                params.provider_ref,
                params.paid_amount_naira,
                params.provider_fee_naira,
                params.currency_code,
              ],
            );
            return rows[0].result;
          });
          return { data, error: null };
        } catch (err) {
          return {
            data: null,
            error: { message: err instanceof Error ? err.message : String(err) },
          };
        }
      },
    });
  }

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    const { rows } = await db.query<{ today: string }>('select current_date::text as today');
    baseDateIso = rows[0].today;

    adminId = await createTestUser(db, {
      email: 'ops-admin@hamlet.test',
      fullName: 'Funmi Admin',
      role: 'admin',
    });
    ownerPartnerId = await createTestUser(db, {
      email: 'owner@hamlet.test',
      fullName: 'Kunle Owner',
      role: 'partner',
    });
    cohostPartnerId = await createTestUser(db, {
      email: 'cohost@hamlet.test',
      fullName: 'Bisi Cohost',
      role: 'partner',
    });
    guestId = await createTestUser(db, {
      email: 'guest@hamlet.test',
      fullName: 'Amaka Guest',
      role: 'guest',
    });

    approvedPropertyId = await submitPropertyAs(ownerPartnerId);
    await asUser(db, adminId, tx =>
      tx.query(`select public.review_partner_property($1, 'approved', $2, $3::jsonb)`, [
        approvedPropertyId,
        'Ownership, identity, mandate, and physical inspection verified.',
        JSON.stringify(VERIFIED_ALL),
      ]),
    );
  });

  describe('Duplicate property listing protection', () => {
    it('blocks duplicate active submissions with the same normalized area, address, and title while permitting distinct units or re-submission after rejection', async () => {
      // Case- and whitespace-insensitive duplicate of approvedPropertyId is rejected
      await expect(
        submitPropertyAs(cohostPartnerId, {
          title: '  the meridian   2-bed sky flat ',
          area: 'victoria island',
          publicAddress: '21  Kofo Abayomi Street, Victoria Island ',
        }),
      ).rejects.toThrow(/already exists in this area/i);

      // Distinct apartment/unit in the same building is allowed
      const distinctUnitId = await submitPropertyAs(ownerPartnerId, {
        title: 'The Meridian Penthouse Unit 8B',
      });
      expect(distinctUnitId).toBeTruthy();

      // Once a submitted unit is rejected, a clean re-application with complete evidence can use that title
      await asUser(db, adminId, tx =>
        tx.query(`select public.review_partner_property($1, 'rejected', $2, $3::jsonb)`, [
          distinctUnitId,
          'Submitted authority letter expired; rejected pending fresh mandate.',
          JSON.stringify({
            ownership: 'verified',
            identity: 'verified',
            authority: 'missing',
            inspection: 'missing',
          }),
        ]),
      );

      const reappliedId = await submitPropertyAs(ownerPartnerId, {
        title: 'The Meridian Penthouse Unit 8B',
      });
      expect(reappliedId).not.toBe(distinctUnitId);
    });
  });

  describe('Verified Paystack webhook confirmation & controlled ledger', () => {
    it('forbids anon and authenticated users (including admins) from calling confirm_booking_payment_webhook or writing directly to booking_payment_records', async () => {
      const booking = await createAcceptedBooking();

      for (const callerId of [guestId, ownerPartnerId, adminId]) {
        await expect(
          asUser(db, callerId, tx =>
            tx.query(
              `select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_FAKE', $2, 0, 'NGN')`,
              [booking.id, booking.guestTotal],
            ),
          ),
        ).rejects.toThrow(/permission denied for function confirm_booking_payment_webhook/i);

        await expect(
          asUser(db, callerId, tx =>
            tx.query(
              `insert into public.booking_payment_records (booking_id, record_type, amount, status)
               values ($1, 'guest_charge', $2, 'reconciled')`,
              [booking.id, booking.guestTotal],
            ),
          ),
        ).rejects.toThrow(/permission denied for table booking_payment_records/i);
      }

      await expect(
        asAnon(db, tx =>
          tx.query(
            `select public.confirm_booking_payment_webhook($1, 'Paystack', 'PSK_FAKE', $2, 0, 'NGN')`,
            [booking.id, booking.guestTotal],
          ),
        ),
      ).rejects.toThrow(/permission denied for function confirm_booking_payment_webhook/i);
    });

    it('rejects tampered webhook signatures, confirms valid signed webhooks idempotently, and reconciles the 20% markup without deducting from owner proceeds', async () => {
      // Grant an explicit 10% co-host commission on the property before payment
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.grant_property_assignment($1, $2::uuid, $3, $4, $5)`,
          [
            approvedPropertyId,
            cohostPartnerId,
            'Guest check-in and concierge operations',
            0.1,
            'Mandate #CM-2026-088 signed 12 Oct 2026',
          ],
        ),
      );

      // 2 nights × 100,000 = 200,000 subtotal (B)
      // mandatory cleaning = 20,000
      // 20% domestic markup on B = 40,000
      // guestTotal = 260,000; refundable deposit = 80,000
      const booking = await createAcceptedBooking('HML-PAY-1001', 2);
      expect(booking.subtotal).toBe(200_000);
      expect(booking.guestTotal).toBe(260_000);
      expect(booking.deposit).toBe(80_000);

      const webhookBody = {
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_TX_20261023_001',
          amount: 260_000 * 100, // kobo
          fees: 2_000 * 100, // ₦2,000 Paystack fee in kobo
          currency: 'NGN',
          metadata: {
            booking_id: booking.id,
            booking_reference: booking.reference,
          },
        },
      };

      // 1. Forged signature is rejected with 401 and leaves booking unconfirmed
      const badSigRes = await sendWebhookRequest(webhookBody, TEST_WEBHOOK_SECRET, 'deadbeef');
      expect(badSigRes.status).toBe(401);

      const beforeValid = await db.query<{ status: string }>(
        `select status from public.bookings where id = $1`,
        [booking.id],
      );
      expect(beforeValid.rows[0].status).toBe('awaiting_payment');

      // 2. Valid HMAC-SHA512 signature confirms booking and writes distinct ledger concepts
      const validRes = await sendWebhookRequest(webhookBody);
      expect(validRes.status).toBe(200);
      const validJson = (await validRes.json()) as { ok: boolean; result: ConfirmWebhookResult };
      expect(validJson.ok).toBe(true);
      expect(validJson.result.status).toBe('confirmed');
      expect(validJson.result.variance).toBe(0);

      const confirmedBooking = await db.query<{
        status: string;
        payment_provider: string;
        payment_reference: string;
      }>(
        `select status, payment_provider, payment_reference from public.bookings where id = $1`,
        [booking.id],
      );
      expect(confirmedBooking.rows[0]).toEqual({
        status: 'confirmed',
        payment_provider: 'Paystack',
        payment_reference: 'PSK_TX_20261023_001',
      });

      const { rows: ledgerRows } = await db.query<LedgerRow>(
        `select id::text, booking_id, record_type, amount, provider_reference, status,
                description, variance, note, operator_name
         from public.booking_payment_records
         where booking_id = $1
         order by record_type asc`,
        [booking.id],
      );

      const byType = new Map(ledgerRows.map(r => [r.record_type, r]));
      expect(ledgerRows).toHaveLength(9);
      expect(byType.get('guest_charge')?.amount).toBe(260_000);
      expect(byType.get('guest_charge')?.status).toBe('reconciled');
      // Owner revenue is full 200,000 + 20,000 mandatory — 0% HAMLET owner fee!
      expect(byType.get('accommodation_revenue')?.amount).toBe(200_000);
      expect(byType.get('mandatory_charges')?.amount).toBe(20_000);
      expect(byType.get('guest_service_fee')?.amount).toBe(40_000);
      expect(byType.get('payment_reserve')?.amount).toBe(5_000);
      expect(byType.get('hamlet_allocation')?.amount).toBe(35_000);
      // No closing agent or eligible referrer is attributed in this fixture:
      // HAMLET allocation + internal reserve must reconcile exactly to the 20% markup.
      expect(
        (byType.get('hamlet_allocation')?.amount ?? 0) +
        (byType.get('payment_reserve')?.amount ?? 0),
      ).toBe(byType.get('guest_service_fee')?.amount);
      expect(byType.get('deposit_hold')?.amount).toBe(80_000);
      expect(byType.get('provider_charge')?.amount).toBe(2_000);
      expect(byType.get('provider_charge')?.note).toContain('internal reserve');
      expect(byType.get('partner_commission')?.amount).toBe(20_000); // 10% × 200,000
      expect(byType.get('partner_commission')?.note).toBe('Mandate #CM-2026-088 signed 12 Oct 2026');

      // 3. Duplicate webhook delivery is idempotent and creates zero extra ledger lines
      const replayRes = await sendWebhookRequest(webhookBody);
      expect(replayRes.status).toBe(200);
      const replayJson = (await replayRes.json()) as { ok: boolean; result: ConfirmWebhookResult };
      expect(replayJson.result.status).toBe('already_confirmed');

      const { rows: afterReplayRows } = await db.query<{ count: string }>(
        `select count(*)::text as count from public.booking_payment_records where booking_id = $1`,
        [booking.id],
      );
      expect(Number(afterReplayRows[0].count)).toBe(9);
    });

    it('flags underpaid webhook callbacks with negative variance without confirming the booking, and allows admin ledger reconciliation', async () => {
      const booking = await createAcceptedBooking('HML-PAY-UNDER', 2); // expects 260,000 NGN

      const underpaidRes = await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_TX_UNDERPAID_01',
          amount: 200_000 * 100, // 60,000 NGN short
          currency: 'NGN',
          metadata: { booking_id: booking.id },
        },
      });

      expect(underpaidRes.status).toBe(200);
      const body = (await underpaidRes.json()) as { ok: boolean; result: ConfirmWebhookResult };
      expect(body.result.status).toBe('flagged_underpayment');
      expect(body.result.variance).toBe(-60_000);

      // Booking remains awaiting_payment — never prematurely confirmed!
      const bookingCheck = await db.query<{ status: string }>(
        `select status from public.bookings where id = $1`,
        [booking.id],
      );
      expect(bookingCheck.rows[0].status).toBe('awaiting_payment');

      const { rows: flagged } = await asUser(db, adminId, tx =>
        tx.query<LedgerRow>(
          `select id::text, booking_id, record_type, amount, provider_reference, status,
                  description, variance, note, operator_name
           from public.booking_payment_records
           where booking_id = $1`,
          [booking.id],
        ),
      );
      expect(flagged).toHaveLength(1);
      expect(flagged[0].status).toBe('flagged');
      expect(flagged[0].variance).toBe(-60_000);

      // Admin cannot flag/keep non-zero variance without an 8+ char reconciliation note
      await expect(
        asUser(db, adminId, tx =>
          tx.query(`select public.reconcile_ledger_entry($1::uuid, 'flagged', -26000, 'short')`, [
            flagged[0].id,
          ]),
        ),
      ).rejects.toThrow(/reconciliation note/i);

      // Admin reconciles after manual settlement adjustment
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.reconcile_ledger_entry($1::uuid, 'reconciled', 0, 'Shortfall refunded and reconciled against statement #ST-19')`,
          [flagged[0].id],
        ),
      );

      const { rows: reconciled } = await db.query<LedgerRow>(
        `select status, variance, operator_name, note from public.booking_payment_records where id = $1::uuid`,
        [flagged[0].id],
      );
      expect(reconciled[0]).toMatchObject({
        status: 'reconciled',
        variance: 0,
        operator_name: 'Funmi Admin',
        note: 'Shortfall refunded and reconciled against statement #ST-19',
      });
    });
  });

  describe('Post-confirmation booking operations & refunds', () => {
    it('supports admin operational transitions (completed, disputed, cancelled with pending refund) and audited refund recording', async () => {
      const booking = await createAcceptedBooking('HML-OPS-001', 2);
      await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_OPS_001',
          amount: booking.guestTotal * 100,
          currency: 'NGN',
          metadata: { booking_id: booking.id },
        },
      });

      // Partner cannot mark confirmed bookings completed, disputed, or refunded
      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(`select public.transition_booking($1, 'completed')`, [booking.id]),
        ),
      ).rejects.toThrow(/Invalid booking transition/i);
      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.record_booking_refund($1, 50000, 'PSK_RFD_X', 'Unauthorized partner refund')`,
            [booking.id],
          ),
        ),
      ).rejects.toThrow(/Only administrators can record booking refunds/i);

      // Admin flags booking disputed with documented note, then cancels -> refund_status becomes pending_review
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking($1, 'disputed', 'Power outage reported on check-in evening')`,
          [booking.id],
        ),
      );
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking($1, 'cancelled', 'Cancelled by operations with full refund approved')`,
          [booking.id],
        ),
      );

      const afterCancel = await db.query<{ status: string; refund_status: string }>(
        `select status, refund_status from public.bookings where id = $1`,
        [booking.id],
      );
      expect(afterCancel.rows[0]).toEqual({
        status: 'cancelled',
        refund_status: 'pending_review',
      });

      // Over-refunding above guestTotal + deposit is rejected
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.record_booking_refund($1, $2, 'PSK_RFD_OVER', 'Excessive refund test')`,
            [booking.id, booking.guestTotal + booking.deposit + 1],
          ),
        ),
      ).rejects.toThrow(/cannot exceed booking total plus deposit/i);

      // A booking cannot be marked refunded until the external transfer reference exists.
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.record_booking_refund($1, $2, null, 'Refund reference intentionally omitted')`,
            [booking.id, booking.guestTotal],
          ),
        ),
      ).rejects.toThrow(/completed bank or payment-provider refund reference is required/i);

      // Valid refund updates booking to refunded, sets refund_status = processed, and logs refund ledger entry
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.record_booking_refund($1, $2, 'PSK_RFD_001', 'Full guest total refunded via Paystack reversal')`,
          [booking.id, booking.guestTotal],
        ),
      );

      const afterRefund = await db.query<{
        status: string;
        refund_status: string;
        refund_amount: number;
      }>(
        `select status, refund_status, refund_amount from public.bookings where id = $1`,
        [booking.id],
      );
      expect(afterRefund.rows[0]).toEqual({
        status: 'refunded',
        refund_status: 'processed',
        refund_amount: booking.guestTotal,
      });

      const { rows: refundLedger } = await db.query<LedgerRow>(
        `select record_type, amount, status, provider_reference, operator_name
         from public.booking_payment_records
         where booking_id = $1 and record_type = 'refund'`,
        [booking.id],
      );
      expect(refundLedger).toHaveLength(1);
      expect(refundLedger[0]).toEqual({
        record_type: 'refund',
        amount: booking.guestTotal,
        status: 'reconciled',
        provider_reference: 'PSK_RFD_001',
        operator_name: 'Funmi Admin',
      });

      // A webhook/operator replay with the same provider reference is idempotent.
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.record_booking_refund($1, $2, 'PSK_RFD_001', 'Full guest total refunded via Paystack reversal')`,
          [booking.id, booking.guestTotal],
        ),
      );
      const replayCount = await db.query<{ count: string }>(
        `select count(*)::text as count from public.booking_payment_records where booking_id = $1 and record_type = 'refund'`,
        [booking.id],
      );
      expect(Number(replayCount.rows[0].count)).toBe(1);
    });
  });

  describe('Issues & accountability workflow', () => {
    it('tracks issue reporting, partner investigation updates, admin assignment/escalation/resolution/closure, and blocks direct updates or reopening closed issues', async () => {
      const booking = await createAcceptedBooking('HML-ISS-001', 2);
      await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_ISS_001',
          amount: booking.guestTotal * 100,
          currency: 'NGN',
          metadata: { booking_id: booking.id },
        },
      });

      // Seeded as the table owner: guests report issues through report_booking_issue, not table inserts.
      const issue = await asFixtureOwner(db, guestId, async tx => {
        const { rows } = await tx.query<{
          id: string;
          reference: string;
          status: string;
          timeline: Array<{ label: string }>;
        }>(
          `insert into public.booking_issues (
             reference, booking_id, reporter_id, category, severity, subject, description
           ) values (
             'HML-IS-TEST-01', $1, $2::uuid, 'Property condition', 'high',
             'AC not cooling in master bedroom', 'Split unit blowing warm air upon arrival.'
           )
           returning id::text, reference, status, timeline`,
          [booking.id, guestId],
        );
        return rows[0];
      });

      expect(issue.status).toBe('open');
      expect(issue.timeline).toHaveLength(1);
      expect(issue.timeline[0].label).toBe('Issue reported');

      // Direct UPDATE on booking_issues is blocked
      await expect(
        asUser(db, adminId, tx =>
          tx.query(`update public.booking_issues set status = 'closed' where id = $1::uuid`, [
            issue.id,
          ]),
        ),
      ).rejects.toThrow(/permission denied for table booking_issues/i);

      // Assigned property partner can mark investigating, but CANNOT resolve or close
      await asUser(db, ownerPartnerId, tx =>
        tx.query(
          `select public.transition_booking_issue($1::uuid, 'investigating', 'HVAC technician dispatched for 4 PM')`,
          [issue.id],
        ),
      );
      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.transition_booking_issue($1::uuid, 'resolved', 'Fixed by partner', null, null, 'Compressor capacitor replaced')`,
            [issue.id],
          ),
        ),
      ).rejects.toThrow(/HAMLET operations assigns, resolves, and closes issues/i);

      // Admin assigns, resolves (requires >= 8 char resolution), and closes
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking_issue($1::uuid, 'assigned', 'Assigned to operations lead', $2::uuid, 'Funmi Admin', null)`,
          [issue.id, adminId],
        ),
      );

      await expect(
        asUser(db, adminId, tx =>
          tx.query(`select public.transition_booking_issue($1::uuid, 'resolved', 'ok')`, [
            issue.id,
          ]),
        ),
      ).rejects.toThrow(/documented resolution summary/i);

      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking_issue($1::uuid, 'resolved', 'Guest confirmed AC cooling', null, null, 'Capacitor replaced and verified with guest at 5:15 PM.')`,
          [issue.id],
        ),
      );
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking_issue($1::uuid, 'closed', 'SLA met; case closed.')`,
          [issue.id],
        ),
      );

      const finalIssue = await db.query<{
        status: string;
        assignee_name: string;
        resolution: string;
        timeline: Array<{ label: string }>;
      }>(
        `select status, assignee_name, resolution, timeline from public.booking_issues where id = $1::uuid`,
        [issue.id],
      );
      expect(finalIssue.rows[0].status).toBe('closed');
      expect(finalIssue.rows[0].assignee_name).toBe('Funmi Admin');
      expect(finalIssue.rows[0].resolution).toContain('Capacitor replaced');
      expect(finalIssue.rows[0].timeline).toHaveLength(5);

      // Closed issues cannot be reopened
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.transition_booking_issue($1::uuid, 'investigating', 'Attempt reopen')`,
            [issue.id],
          ),
        ),
      ).rejects.toThrow(/Closed issues cannot be modified/i);
    });
  });

  describe('Partner property assignments & agreed commissions', () => {
    it('enforces admin-only granting, written commission references, and immediate self- or admin-revocation', async () => {
      // Non-admin cannot grant assignments
      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.grant_property_assignment($1, $2::uuid, 'Co-host access', null, '')`,
            [approvedPropertyId, cohostPartnerId],
          ),
        ),
      ).rejects.toThrow(/Only administrators can grant property assignments/i);

      // Cannot grant assignment to a guest profile
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.grant_property_assignment($1, $2::uuid, 'Invalid guest assignment', null, '')`,
            [approvedPropertyId, guestId],
          ),
        ),
      ).rejects.toThrow(/Target account must be an approved partner/i);

      // Recording a commission without a written agreement reference (>= 8 chars) is rejected
      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.grant_property_assignment($1, $2::uuid, 'Full co-host scope', 0.12, 'verbal')`,
            [approvedPropertyId, cohostPartnerId],
          ),
        ),
      ).rejects.toThrow(/written agreement reference/i);

      // Valid grant activates booking access for cohostPartnerId
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.grant_property_assignment($1, $2::uuid, 'Guest check-in and availability checks', 0.12, 'Mandate #CM-2026-104')`,
          [approvedPropertyId, cohostPartnerId],
        ),
      );

      const booking = await createAcceptedBooking('HML-ASG-001', 2);
      const visibleBeforeRevoke = await asUser(db, cohostPartnerId, async tx => {
        const { rows } = await tx.query<{ id: string }>(
          `select id from public.bookings where id = $1`,
          [booking.id],
        );
        return rows;
      });
      expect(visibleBeforeRevoke).toHaveLength(1);

      // Partner can voluntarily revoke their own assignment; access is removed immediately
      await asUser(db, cohostPartnerId, tx =>
        tx.query(
          `select public.revoke_property_assignment($1, $2::uuid, 'End of co-hosting contract')`,
          [approvedPropertyId, cohostPartnerId],
        ),
      );

      const visibleAfterRevoke = await asUser(db, cohostPartnerId, async tx => {
        const { rows } = await tx.query<{ id: string }>(
          `select id from public.bookings where id = $1`,
          [booking.id],
        );
        return rows;
      });
      expect(visibleAfterRevoke).toHaveLength(0);
    });
  });
  describe('Owner-funded agent deal settlement and cancellation reconciliation', () => {
    it('snapshots an accepted deal, nets owner accommodation proceeds, records mandatory charges and reverses the unpaid agent payable on cancellation', async () => {
      const offer = await asFixtureOwner(db, ownerPartnerId, async tx => {
        // The property was created through the submit/review workflow. Seed the
        // already-authorised owner offer as the fixture owner because this test
        // focuses on booking snapshot + ledger behaviour; the separate offer
        // privilege/RLS tests cover browser-role access boundaries.
        const { rows } = await tx.query<{ id: string }>(
          `insert into public.owner_agent_deal_offers (
             property_id, created_by, target_agent_id, commission_type,
             commission_rate_bps, terms_note, status
           ) values ($1, $2::uuid, $3::uuid, 'percentage', 3000,
             '30% owner-funded closing agreement for this test', 'open')
           returning id`,
          [approvedPropertyId, ownerPartnerId, cohostPartnerId],
        );
        return rows[0].id;
      });

      await asUser(db, cohostPartnerId, tx =>
        tx.query(`select public.accept_owner_agent_deal_offer($1::uuid)`, [offer]),
      );

      const checkIn = addDays(baseDateIso, 12);
      const checkOut = addDays(baseDateIso, 14);
      const booking = await asUser(db, guestId, async tx => {
        const { rows } = await tx.query<{
          id: string;
          reference: string;
          guest_total: number;
          accommodation_subtotal: number;
          mandatory_total: number;
          refundable_deposit: number;
          owner_agent_deal_commission_ngn: number;
          closing_agent_commission_ngn: number;
        }>(
          `insert into public.bookings (
             reference, property_id, guest_id, check_in, check_out, guest_count,
             closing_agent_id
           ) values ('HML-HYBRID-LEDGER-01', $1, $2::uuid, $3::date, $4::date, 2, $5::uuid)
           returning id, reference, guest_total, accommodation_subtotal, mandatory_total,
             refundable_deposit, owner_agent_deal_commission_ngn, closing_agent_commission_ngn`,
          [approvedPropertyId, guestId, checkIn, checkOut, cohostPartnerId],
        );
        return rows[0];
      });

      expect(booking.accommodation_subtotal).toBe(200_000);
      expect(booking.mandatory_total).toBe(20_000);
      expect(booking.guest_total).toBe(260_000);
      expect(booking.refundable_deposit).toBe(80_000);
      expect(booking.owner_agent_deal_commission_ngn).toBe(60_000);
      expect(booking.closing_agent_commission_ngn).toBe(0);

      await asUser(db, ownerPartnerId, tx =>
        tx.query(`select public.transition_booking($1, 'awaiting_payment', 'Approved for payment')`, [booking.id]),
      );

      const paymentResponse = await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_HYBRID_LEDGER_001',
          amount: booking.guest_total * 100,
          fees: 2_000 * 100,
          currency: 'NGN',
          metadata: { booking_id: booking.id, booking_reference: booking.reference },
        },
      });
      expect(paymentResponse.status).toBe(200);

      const ledger = await db.query<{ record_type: string; amount: number; payout_status: string }>(
        `select record_type, amount, payout_status
         from public.booking_payment_records
         where booking_id = $1
         order by record_type`,
        [booking.id],
      );
      const byType = new Map(ledger.rows.map(row => [row.record_type, row]));
      expect(byType.get('guest_charge')?.amount).toBe(260_000);
      expect(byType.get('accommodation_revenue')?.amount).toBe(140_000);
      expect(byType.get('mandatory_charges')?.amount).toBe(20_000);
      expect(byType.get('owner_agent_deal_commission')?.amount).toBe(60_000);
      expect(byType.get('owner_agent_deal_commission')?.payout_status).toBe('pending');
      expect(byType.get('deposit_hold')?.amount).toBe(80_000);

      // The booking lifecycle requires a documented dispute before cancellation
      // once payment has been confirmed. Exercise the real allowed transition path.
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking($1, 'disputed', 'Guest requested cancellation before stay')`,
          [booking.id],
        ),
      );
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_booking($1, 'cancelled', 'Cancellation approved after review')`,
          [booking.id],
        ),
      );

      const reversed = await db.query<{ payout_status: string; status: string }>(
        `select payout_status, status from public.booking_payment_records
         where booking_id = $1 and record_type = 'owner_agent_deal_commission'`,
        [booking.id],
      );
      expect(reversed.rows[0]).toEqual({ payout_status: 'reversed', status: 'reconciled' });
    });
  });


  describe('Standard closing commission, direct referral reward and deposit separation', () => {
    it('accrues the standard agent and eligible direct-referrer shares, then reverses unpaid rewards on refund while keeping the caution deposit separate', async () => {
      // A live 90-day partner referral: the referrer introduced the closing agent.
      const referral = await asServiceRole(db, async tx => {
        const { rows } = await tx.query<{ id: string }>(
          `insert into public.partner_referrals (
             referrer_partner_id, referred_partner_id, referral_code, status,
             earning_window_days, activated_at, eligibility_starts_at, eligibility_ends_at
           ) values ($1::uuid, $2::uuid, 'HML-DIRECT-REF', 'active',
             90, now() - interval '2 days', now() - interval '2 days', now() + interval '88 days')
           returning id`,
          [ownerPartnerId, cohostPartnerId],
        );
        return rows[0].id;
      });
      expect(referral).toBeTruthy();

      const booking = await asUser(db, guestId, async tx => {
        const { rows } = await tx.query<{
          id: string;
          reference: string;
          guest_total: number;
          accommodation_subtotal: number;
          direct_referrer_id: string;
          direct_referrer_reward_ngn: number;
          closing_agent_commission_ngn: number;
          refundable_deposit: number;
        }>(
          `insert into public.bookings (
             reference, property_id, guest_id, check_in, check_out, guest_count,
             closing_agent_id
           ) values ('HML-REFERRAL-LEDGER-01', $1, $2::uuid, $3::date, $4::date, 2, $5::uuid)
           returning id, reference, guest_total, accommodation_subtotal,
             direct_referrer_id, direct_referrer_reward_ngn,
             closing_agent_commission_ngn, refundable_deposit`,
          [approvedPropertyId, guestId, addDays(baseDateIso, 16), addDays(baseDateIso, 18), cohostPartnerId],
        );
        return rows[0];
      });

      expect(booking.accommodation_subtotal).toBe(200_000);
      expect(booking.guest_total).toBe(260_000);
      expect(booking.refundable_deposit).toBe(80_000);
      expect(booking.direct_referrer_id).toBe(ownerPartnerId);
      expect(booking.direct_referrer_reward_ngn).toBe(5_000);
      expect(booking.closing_agent_commission_ngn).toBe(20_000);

      await asUser(db, ownerPartnerId, tx =>
        tx.query(`select public.transition_booking($1, 'awaiting_payment', 'Ready for payment')`, [booking.id]),
      );
      const paid = await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_REFERRAL_LEDGER_001',
          amount: booking.guest_total * 100,
          fees: 2_000 * 100,
          currency: 'NGN',
          metadata: { booking_id: booking.id, booking_reference: booking.reference },
        },
      });
      expect(paid.status).toBe(200);

      const beforeCompletion = await db.query<{ record_type: string; amount: number; payout_status: string }>(
        `select record_type, amount, payout_status from public.booking_payment_records
         where booking_id = $1`,
        [booking.id],
      );
      const beforeTypes = new Map(beforeCompletion.rows.map(row => [row.record_type, row]));
      expect(beforeTypes.get('guest_charge')?.amount).toBe(260_000);
      expect(beforeTypes.get('accommodation_revenue')?.amount).toBe(200_000);
      expect(beforeTypes.get('mandatory_charges')?.amount).toBe(20_000);
      expect(beforeTypes.get('closing_agent_commission')?.amount).toBe(20_000);
      expect(beforeTypes.get('deposit_hold')?.amount).toBe(80_000);
      expect(beforeTypes.has('referral_reward')).toBe(false);

      // The recurring direct-referral reward is earned only after stay completion.
      await asUser(db, adminId, tx =>
        tx.query(`select public.transition_booking($1, 'completed', 'Guest stay completed successfully')`, [booking.id]),
      );

      const accrued = await db.query<{ reward_amount_ngn: number; payout_status: string }>(
        `select reward_amount_ngn, payout_status
         from public.partner_referral_rewards where booking_id = $1`,
        [booking.id],
      );
      expect(accrued.rows).toEqual([{ reward_amount_ngn: 5_000, payout_status: 'pending' }]);

      const referralLedger = await db.query<{ amount: number; payout_status: string; beneficiary_user_id: string }>(
        `select amount, payout_status, beneficiary_user_id
         from public.booking_payment_records
         where booking_id = $1 and record_type = 'referral_reward'`,
        [booking.id],
      );
      expect(referralLedger.rows).toEqual([{
        amount: 5_000,
        payout_status: 'pending',
        beneficiary_user_id: ownerPartnerId,
      }]);

      // A documented post-stay dispute/refund reverses unpaid closing and referral rewards.
      await asUser(db, adminId, tx =>
        tx.query(`select public.transition_booking($1, 'disputed', 'Guest reported a material stay issue')`, [booking.id]),
      );
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.record_booking_refund($1, 260000, 'PSK_REFUND_001', 'Approved full stay refund after review')`,
          [booking.id],
        ),
      );

      const reversed = await db.query<{ record_type: string; amount: number; payout_status: string }>(
        `select record_type, amount, payout_status
         from public.booking_payment_records
         where booking_id = $1
           and record_type in ('closing_agent_commission', 'referral_reward', 'commission_reversal', 'referral_reversal', 'deposit_hold')
         order by record_type`,
        [booking.id],
      );
      const reversedByType = new Map(reversed.rows.map(row => [row.record_type, row]));
      expect(reversedByType.get('closing_agent_commission')?.payout_status).toBe('reversed');
      expect(reversedByType.get('referral_reward')?.payout_status).toBe('reversed');
      expect(reversedByType.get('commission_reversal')?.amount).toBe(20_000);
      expect(reversedByType.get('referral_reversal')?.amount).toBe(5_000);
      // The caution deposit remains its own held liability; a stay refund does not silently
      // convert it into HAMLET income or merge it into the accommodation/commission ledger.
      expect(reversedByType.get('deposit_hold')?.amount).toBe(80_000);

      const referralAfterRefund = await db.query<{ payout_status: string; reversal_reason: string }>(
        `select payout_status, reversal_reason
         from public.partner_referral_rewards where booking_id = $1`,
        [booking.id],
      );
      expect(referralAfterRefund.rows[0].payout_status).toBe('reversed');
      expect(referralAfterRefund.rows[0].reversal_reason).toContain('refunded');
    });
  });


  describe('Caution evidence custody and refund settlement invariants', () => {
    it('stores private booking-scoped evidence, prevents evidence removal, and reconciles the exact refund/deduction split', async () => {
      const booking = await createAcceptedBooking('HML-CAUTION-EVIDENCE-01', 2);
      const payment = await sendWebhookRequest({
        event: 'charge.success',
        data: {
          status: 'success',
          reference: 'PSK_CAUTION_EVIDENCE_001',
          amount: booking.guestTotal * 100,
          fees: 2_000 * 100,
          currency: 'NGN',
          metadata: { booking_id: booking.id, booking_reference: booking.reference },
        },
      });
      expect(payment.status).toBe(200);

      const bucket = await db.query<{ public: boolean; file_size_limit: number }>(
        `select public, file_size_limit from storage.buckets where id = 'caution-evidence'`,
      );
      expect(bucket.rows).toEqual([{ public: false, file_size_limit: 8_388_608 }]);

      const evidence = {
        path: `${booking.id}/inspection-photo-1.jpg`,
        file_name: 'inspection-photo-1.jpg',
        content_type: 'image/jpeg',
        size_bytes: 256_000,
        uploaded_by: ownerPartnerId,
      };

      await asUser(db, ownerPartnerId, tx =>
        tx.query(
          `insert into storage.objects (bucket_id, name)
           values ('caution-evidence', $1)`,
          [evidence.path],
        ),
      );

      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.transition_caution_deposit($1, 'inspection_pending', 0, 0, 'Inspection note with missing object.', null, null, $2::jsonb)`,
            [booking.id, JSON.stringify([{ ...evidence, path: `${booking.id}/missing-photo.jpg` }])],
          ),
        ),
      ).rejects.toThrow(/Uploaded caution evidence file was not found/i);

      await asUser(db, ownerPartnerId, tx =>
        tx.query(
          `select public.transition_caution_deposit(
             $1, 'inspection_pending', 0, 0, $2, null, null, $3::jsonb
           )`,
          [booking.id, 'Post-checkout inspection documented with timestamped photos.', JSON.stringify([evidence])],
        ),
      );

      const guestEvidence = await asUser(db, guestId, tx =>
        tx.query<{ name: string }>(
          `select name from storage.objects where bucket_id = 'caution-evidence' and name = $1`,
          [evidence.path],
        ),
      );
      expect(guestEvidence.rows).toHaveLength(1);

      const unrelatedGuestId = await createTestUser(db, {
        email: 'unrelated-guest@hamlet.test',
        fullName: 'Unrelated Guest',
        role: 'guest',
      });
      const hiddenEvidence = await asUser(db, unrelatedGuestId, tx =>
        tx.query<{ name: string }>(
          `select name from storage.objects where bucket_id = 'caution-evidence' and name = $1`,
          [evidence.path],
        ),
      );
      expect(hiddenEvidence.rows).toHaveLength(0);

      await expect(
        asUser(db, guestId, tx =>
          tx.query(
            `insert into storage.objects (bucket_id, name)
             values ('caution-evidence', $1)`,
            [`${booking.id}/guest-forged.jpg`],
          ),
        ),
      ).rejects.toThrow(/row-level security|policy/i);

      const stored = await db.query<{ evidence: unknown; status: string }>(
        `select evidence, status from public.booking_caution_deposits where booking_id = $1`,
        [booking.id],
      );
      expect(stored.rows[0].status).toBe('inspection_pending');
      expect(stored.rows[0].evidence).toEqual([evidence]);

      const orphanPath = `${booking.id}/orphan-upload.jpg`;
      await asUser(db, ownerPartnerId, tx =>
        tx.query(
          `insert into storage.objects (bucket_id, name) values ('caution-evidence', $1)`,
          [orphanPath],
        ),
      );
      await asUser(db, ownerPartnerId, tx =>
        tx.query(
          `delete from storage.objects where bucket_id = 'caution-evidence' and name = $1`,
          [orphanPath],
        ),
      );

      const linkedDelete = await asUser(db, ownerPartnerId, tx =>
        tx.query<{ name: string }>(
          `delete from storage.objects where bucket_id = 'caution-evidence' and name = $1 returning name`,
          [evidence.path],
        ),
      );
      expect(linkedDelete.rows).toHaveLength(0);

      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.transition_caution_deposit($1, 'inspection_pending', 0, 0, 'Inspection follow-up recorded.', null, null, '[]'::jsonb)`,
            [booking.id],
          ),
        ),
      ).rejects.toThrow(/Existing caution evidence cannot be removed/i);

      await expect(
        asUser(db, ownerPartnerId, tx =>
          tx.query(
            `select public.transition_caution_deposit($1, 'partially_refunded', 10_000, 70_000, 'Inspection complete.', 'Damaged linen replacement', 'BANK-REF-CAUTION-01', $2::jsonb)`,
            [booking.id, JSON.stringify([evidence])],
          ),
        ),
      ).rejects.toThrow(/final refund execution requires HAMLET admin/i);

      await expect(
        asUser(db, adminId, tx =>
          tx.query(
            `select public.transition_caution_deposit($1, 'refund_completed', 0, 70_000, 'Inspection complete.', null, 'BANK-REF-CAUTION-01', $2::jsonb)`,
            [booking.id, JSON.stringify([evidence])],
          ),
        ),
      ).rejects.toThrow(/completed full refund must return the entire deposit/i);

      await asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_caution_deposit($1, 'partially_refunded', 10_000, 70_000, 'Inspection complete; guest informed of deduction.', 'Damaged linen replacement supported by attached photos', 'BANK-REF-CAUTION-01', $2::jsonb)`,
          [booking.id, JSON.stringify([evidence])],
        ),
      );

      const finalDeposit = await db.query<{
        status: string;
        deducted_amount_ngn: number;
        refunded_amount_ngn: number;
        refund_reference: string;
        evidence: unknown;
      }>(
        `select status, deducted_amount_ngn, refunded_amount_ngn, refund_reference, evidence
         from public.booking_caution_deposits where booking_id = $1`,
        [booking.id],
      );
      expect(finalDeposit.rows[0]).toEqual({
        status: 'partially_refunded',
        deducted_amount_ngn: 10_000,
        refunded_amount_ngn: 70_000,
        refund_reference: 'BANK-REF-CAUTION-01',
        evidence: [evidence],
      });

      const cautionLedger = await db.query<{ record_type: string; amount: number }>(
        `select record_type, amount from public.booking_payment_records
         where booking_id = $1 and record_type in ('caution_deduction', 'caution_refund')
         order by record_type`,
        [booking.id],
      );
      expect(cautionLedger.rows).toEqual([
        { record_type: 'caution_deduction', amount: 10_000 },
        { record_type: 'caution_refund', amount: 70_000 },
      ]);
    });
  });


  it('reconciles a guest payment record independently of beneficiary payout status and preserves its amount', async () => {
    const booking = await createAcceptedBooking('HML-LEDGER-RECON-01', 2);
    const payment = await sendWebhookRequest({
      event: 'charge.success',
      data: {
        status: 'success',
        reference: 'PSK_LEDGER_RECON_001',
        amount: booking.guestTotal * 100,
        fees: 2_000 * 100,
        currency: 'NGN',
        metadata: { booking_id: booking.id, booking_reference: booking.reference },
      },
    });
    expect(payment.status).toBe(200);

    const { rows } = await db.query<{ id: string; amount: number; payout_status: string; status: string }>(
      `select id, amount, payout_status, status
       from public.booking_payment_records
       where booking_id = $1 and record_type = 'guest_charge'`,
      [booking.id],
    );
    const guestCharge = rows[0];
    expect(guestCharge.amount).toBe(booking.guestTotal);
    expect(guestCharge.payout_status).toBe('not_applicable');

    await expect(
      asUser(db, ownerPartnerId, tx =>
        tx.query(
          `select public.reconcile_booking_payment_record($1::uuid, 'flagged', 'Provider statement mismatch')`,
          [guestCharge.id],
        ),
      ),
    ).rejects.toThrow(/Only active administrators can reconcile/i);

    await asUser(db, adminId, tx =>
      tx.query(
        `select public.reconcile_booking_payment_record($1::uuid, 'flagged', 'Provider statement mismatch under review')`,
        [guestCharge.id],
      ),
    );
    await asUser(db, adminId, tx =>
      tx.query(
        `select public.reconcile_booking_payment_record($1::uuid, 'reconciled', 'Matched Paystack settlement statement PSK-001')`,
        [guestCharge.id],
      ),
    );

    const after = await db.query<{ amount: number; payout_status: string; status: string; note: string }>(
      `select amount, payout_status, status, note
       from public.booking_payment_records where id = $1`,
      [guestCharge.id],
    );
    expect(after.rows[0]).toEqual({
      amount: booking.guestTotal,
      payout_status: 'not_applicable',
      status: 'reconciled',
      note: 'Matched Paystack settlement statement PSK-001',
    });
  });

});
