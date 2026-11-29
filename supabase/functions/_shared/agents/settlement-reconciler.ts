import { type Severity, type SuggestionDraft, formatNgn } from './types.ts';

export interface ReconBooking {
  id: string;
  reference: string;
  status: string;
  accommodation_subtotal: number;
  hamlet_guest_fee: number;
  guest_total: number;
  mandatory_total: number;
  settlement_total_ngn: number;
  international_buffer_ngn_equiv: number;
  closing_agent_id: string | null;
  closing_agent_commission_ngn: number;
  direct_referrer_id: string | null;
  direct_referrer_reward_ngn: number;
  hamlet_allocation_ngn: number;
  payment_reserve_ngn: number;
  refundable_deposit: number;
  refund_status: string;
  refund_amount: number | null;
}

export interface LedgerRow {
  booking_id: string;
  record_type: string;
  amount: number;
  status: string;
  payout_status: string;
}

export interface ReconIssue {
  code: string;
  severity: Severity;
  message: string;
}

const TOLERANCE_NGN = 1; // one naira of integer rounding

/** Mirrors public.multiply_ngn_bps: integer basis-point maths, half rounds up. */
export function bps(amount: number, rate: number): number {
  if (amount <= 0 || rate <= 0) return 0;
  return Math.floor((amount * rate + 5000) / 10000);
}

const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE_NGN;

/** Statuses where the guest has paid, so the full ledger must exist. */
const PAID_STATUSES = new Set(['confirmed', 'completed', 'no_show', 'disputed']);
/** Statuses where money should no longer be moving to partners. */
const NO_PAYOUT_STATUSES = new Set(['refunded', 'cancelled', 'expired', 'declined']);

/** Checks one booking against docs/PRICING_AND_PAYMENT_CONTRACT.md. */
export function reconcileBooking(booking: ReconBooking, ledger: LedgerRow[]): ReconIssue[] {
  const issues: ReconIssue[] = [];
  const B = booking.accommodation_subtotal;
  const sum = (type: string) =>
    ledger.filter(row => row.record_type === type).reduce((total, row) => total + row.amount, 0);
  const has = (type: string) => ledger.some(row => row.record_type === type);
  const add = (code: string, severity: Severity, message: string) =>
    issues.push({ code, severity, message });

  // 1. Stored pricing agrees with the contract.
  const fee = bps(B, 2000);
  if (!near(booking.hamlet_guest_fee, fee)) {
    add('fee_not_20pct', 'critical',
      `Guest service fee is ${formatNgn(booking.hamlet_guest_fee)}; 20% of ${formatNgn(B)} is ${formatNgn(fee)}.`);
  }
  const expectedTotal = B + fee + booking.mandatory_total;
  if (!near(booking.guest_total, expectedTotal)) {
    add('guest_total_mismatch', 'critical',
      `Guest total is ${formatNgn(booking.guest_total)}; accommodation + 20% fee + mandatory charges is ${formatNgn(expectedTotal)}.`);
  }
  if (!near(booking.settlement_total_ngn, booking.guest_total + booking.international_buffer_ngn_equiv)) {
    add('settlement_total_mismatch', 'high',
      `Settlement total ${formatNgn(booking.settlement_total_ngn)} differs from guest total plus FX buffer ${formatNgn(booking.guest_total + booking.international_buffer_ngn_equiv)}.`);
  }

  // 2. The 20% fee pool is fully and correctly allocated.
  const allocated =
    booking.closing_agent_commission_ngn +
    booking.direct_referrer_reward_ngn +
    booking.payment_reserve_ngn +
    booking.hamlet_allocation_ngn;
  if (!near(allocated, booking.hamlet_guest_fee)) {
    add('allocation_not_equal_fee', 'critical',
      `Allocations add up to ${formatNgn(allocated)} but the fee pool is ${formatNgn(booking.hamlet_guest_fee)}.`);
  }
  if (booking.closing_agent_id && !near(booking.closing_agent_commission_ngn, bps(B, 1000))) {
    add('agent_commission_wrong', 'high',
      `Closing agent commission is ${formatNgn(booking.closing_agent_commission_ngn)}; 10% of ${formatNgn(B)} is ${formatNgn(bps(B, 1000))}.`);
  }
  if (!booking.closing_agent_id && booking.closing_agent_commission_ngn > 0) {
    add('agent_commission_without_agent', 'high', 'A closing agent commission is set but no closing agent is attached.');
  }
  if (booking.direct_referrer_id && !near(booking.direct_referrer_reward_ngn, bps(B, 250))) {
    add('referrer_reward_wrong', 'high',
      `Referral reward is ${formatNgn(booking.direct_referrer_reward_ngn)}; 2.5% of ${formatNgn(B)} is ${formatNgn(bps(B, 250))}.`);
  }
  if (!booking.direct_referrer_id && booking.direct_referrer_reward_ngn > 0) {
    add('referral_without_referrer', 'high', 'A referral reward is set but no eligible referrer is attached.');
  }
  if (!near(booking.payment_reserve_ngn, bps(B, 250))) {
    add('reserve_wrong', 'medium',
      `Payment reserve is ${formatNgn(booking.payment_reserve_ngn)}; 2.5% of ${formatNgn(B)} is ${formatNgn(bps(B, 250))}.`);
  }

  // 3. The ledger matches the booking once the guest has paid.
  if (PAID_STATUSES.has(booking.status)) {
    const flagged = ledger.filter(row => row.status === 'flagged');
    if (flagged.length) {
      add('ledger_flagged', 'high', `${flagged.length} ledger line(s) are flagged for review (for example an under-payment).`);
    }
    const charged = sum('guest_charge');
    if (!has('guest_charge')) {
      add('no_guest_charge', 'critical', 'Booking is paid but the ledger has no guest charge.');
    } else if (!near(charged, booking.settlement_total_ngn)) {
      add('charge_mismatch', 'critical',
        `Ledger shows ${formatNgn(charged)} received; the booking expected ${formatNgn(booking.settlement_total_ngn)}.`);
    }
    const lines: Array<[string, number, string]> = [
      ['accommodation_revenue', B, 'owner accommodation revenue'],
      ['guest_service_fee', booking.hamlet_guest_fee, 'guest service fee'],
    ];
    if (booking.mandatory_total > 0) lines.push(['mandatory_charges', booking.mandatory_total, 'mandatory charges']);
    if (booking.closing_agent_commission_ngn > 0) lines.push(['closing_agent_commission', booking.closing_agent_commission_ngn, 'closing agent commission']);
    if (booking.payment_reserve_ngn > 0) lines.push(['payment_reserve', booking.payment_reserve_ngn, 'payment reserve']);
    if (booking.hamlet_allocation_ngn > 0) lines.push(['hamlet_allocation', booking.hamlet_allocation_ngn, 'HAMLET allocation']);
    if (booking.international_buffer_ngn_equiv > 0) lines.push(['international_buffer', booking.international_buffer_ngn_equiv, 'FX buffer']);
    for (const [type, expected, label] of lines) {
      if (!has(type)) {
        add(`missing_${type}`, 'high', `Ledger is missing the ${label} line (${formatNgn(expected)}).`);
      } else if (!near(sum(type), expected)) {
        add(`wrong_${type}`, 'high', `Ledger ${label} is ${formatNgn(sum(type))}; the booking says ${formatNgn(expected)}.`);
      }
    }
    if (booking.direct_referrer_id && booking.direct_referrer_reward_ngn > 0 && !has('referral_reward')) {
      add('missing_referral_reward', 'high', 'The booking has an eligible referrer but no referral reward line in the ledger.');
    }
  }

  // 4. Money must not leave for bookings that were refunded or never completed.
  if (NO_PAYOUT_STATUSES.has(booking.status)) {
    const leaking = ledger.filter(
      row => ['approved', 'paid'].includes(row.payout_status)
        && ['accommodation_revenue', 'mandatory_charges', 'closing_agent_commission', 'referral_reward', 'partner_commission'].includes(row.record_type),
    );
    if (leaking.length) {
      add('payout_on_dead_booking', 'critical',
        `${leaking.length} payout line(s) are approved or paid on a ${booking.status} booking. Stop the payout and reverse it.`);
    }
  }

  // 5. Refunds.
  if (booking.refund_amount !== null && booking.refund_amount > 0) {
    // Mirrors record_booking_refund: stay payment plus the refundable deposit.
    const ceiling = Math.max(booking.guest_total, booking.settlement_total_ngn) + booking.refundable_deposit;
    if (booking.refund_amount > ceiling + TOLERANCE_NGN) {
      add('refund_above_paid', 'high',
        `Refund of ${formatNgn(booking.refund_amount)} is more than the ${formatNgn(ceiling)} the guest paid including deposit.`);
    }
    if (booking.refund_status === 'processed' && !has('refund')) {
      add('refund_not_in_ledger', 'high', 'Refund is marked processed but there is no refund line in the ledger.');
    }
  }
  return issues;
}

export function reconcileSettlements(bookings: ReconBooking[], ledger: LedgerRow[]): SuggestionDraft[] {
  const byBooking = new Map<string, LedgerRow[]>();
  for (const row of ledger) {
    const list = byBooking.get(row.booking_id);
    if (list) list.push(row);
    else byBooking.set(row.booking_id, [row]);
  }
  const rank: Severity[] = ['info', 'low', 'medium', 'high', 'critical'];
  const out: SuggestionDraft[] = [];
  for (const booking of bookings) {
    const issues = reconcileBooking(booking, byBooking.get(booking.id) ?? []);
    if (!issues.length) continue;
    const severity = issues.reduce<Severity>(
      (acc, issue) => (rank.indexOf(issue.severity) > rank.indexOf(acc) ? issue.severity : acc),
      'info',
    );
    out.push({
      agent: 'settlement-reconciler',
      kind: 'ledger_mismatch',
      severity,
      targetType: 'booking',
      targetId: booking.id,
      title: `${booking.reference}: ledger does not match the pricing contract`,
      summary: issues.map(issue => `• ${issue.message}`).join('\n'),
      recommendation:
        'Do not approve payouts for this booking until it is explained. Compare with the ledger and the Paystack record, then correct or annotate.',
      evidence: { issues, status: booking.status },
      linkPath: '/admin/settlements',
      dedupeKey: `booking:${booking.id}:ledger`,
    });
  }
  return out;
}
