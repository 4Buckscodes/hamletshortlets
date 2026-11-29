import { type Severity, type SuggestionDraft, hoursBetween } from './types.ts';

export interface WatchedBooking {
  id: string;
  reference: string;
  status: string;
  created_at: string;
  /** Latest timeline entry time, falling back to created_at (computed by the caller). */
  last_activity_at: string;
  check_in: string;
  check_out: string;
  payment_deadline: string | null;
  payment_extension_status: string | null;
  refund_status: string;
}

/** Tunable service levels, in hours unless noted. */
export const WATCHDOG_THRESHOLDS = {
  partnerResponseMedium: 3,
  partnerResponseHigh: 12,
  partnerResponseCritical: 24,
  disputeStaleHigh: 48,
  refundStaleHigh: 48,
  /** Matches booking_payment_grace() (15 min) plus a margin before we suspect the job. */
  expiryOverdueMinutes: 30,
  extensionUndecidedMinutes: 20,
  stayNotClosedDays: 1,
} as const;

function draft(
  booking: WatchedBooking,
  kind: string,
  severity: Severity,
  title: string,
  summary: string,
  recommendation: string,
  linkPath: string,
): SuggestionDraft {
  return {
    agent: 'booking-watchdog',
    kind,
    severity,
    targetType: 'booking',
    targetId: booking.id,
    title,
    summary,
    recommendation,
    evidence: {
      reference: booking.reference,
      status: booking.status,
      checkIn: booking.check_in,
      checkOut: booking.check_out,
      paymentDeadline: booking.payment_deadline,
    },
    linkPath,
    dedupeKey: `booking:${booking.id}:${kind}`,
  };
}

/**
 * Reminders and expiry for the payment window already run in the database
 * (run_booking_payment_window_jobs). The watchdog covers what nothing else
 * does: slow partners, undecided extensions, stuck expiry, unclosed stays,
 * and stale disputes/refunds.
 */
export function watchBookings(bookings: WatchedBooking[], now: Date): SuggestionDraft[] {
  const t = WATCHDOG_THRESHOLDS;
  const out: SuggestionDraft[] = [];

  for (const b of bookings) {
    const idleHours = hoursBetween(b.last_activity_at, now);

    if (b.status === 'requested' || b.status === 'checking') {
      const waited = hoursBetween(b.created_at, now);
      if (waited >= t.partnerResponseMedium) {
        const severity: Severity =
          waited >= t.partnerResponseCritical ? 'critical'
          : waited >= t.partnerResponseHigh ? 'high'
          : 'medium';
        out.push(draft(
          b, 'partner_slow', severity,
          `${b.reference}: partner has not answered for ${Math.floor(waited)}h`,
          `The guest asked for ${b.check_in} to ${b.check_out} and is still waiting for the partner to confirm availability. Guests rarely wait past a day.`,
          severity === 'critical'
            ? 'Call the partner now. If they cannot confirm, decline the request so the guest can book elsewhere.'
            : 'Nudge the partner by phone or WhatsApp to accept or decline.',
          '/admin/bookings',
        ));
      }
    }

    if (b.status === 'awaiting_payment' && b.payment_deadline) {
      const minutesLeft = (new Date(b.payment_deadline).getTime() - now.getTime()) / 60_000;
      if (b.payment_extension_status === 'requested' && minutesLeft <= t.extensionUndecidedMinutes) {
        out.push(draft(
          b, 'extension_undecided', 'high',
          `${b.reference}: extension request waiting on the host`,
          `The guest asked for 30 more minutes to pay and nobody has decided. The deadline is ${minutesLeft > 0 ? `in ${Math.ceil(minutesLeft)} min` : 'passed'}.`,
          'Ask the host to approve or decline now. If nobody decides, the booking expires at the deadline.',
          '/admin/bookings',
        ));
      }
      if (minutesLeft < -t.expiryOverdueMinutes) {
        out.push(draft(
          b, 'expiry_overdue', 'high',
          `${b.reference}: payment window passed but booking is still open`,
          `The payment deadline passed ${Math.floor(-minutesLeft)} minutes ago and the booking was not expired. The scheduled expiry job may not be running, so the dates may be blocked.`,
          'Check that the booking payment-window cron job is scheduled, then expire the booking.',
          '/admin/bookings',
        ));
      }
    }

    if (b.status === 'confirmed') {
      const daysSinceCheckout = (now.getTime() - new Date(b.check_out).getTime()) / 86_400_000;
      if (daysSinceCheckout >= t.stayNotClosedDays) {
        out.push(draft(
          b, 'stay_not_closed', 'medium',
          `${b.reference}: stay ended but booking is not completed`,
          `Checkout was ${Math.floor(daysSinceCheckout)} day(s) ago. Partner payouts and the guest's feedback request wait for completion.`,
          'Confirm nothing went wrong with the stay, then mark it completed (or no-show).',
          '/admin/bookings',
        ));
      }
    }

    if (b.status === 'disputed' && idleHours >= t.disputeStaleHigh) {
      out.push(draft(
        b, 'dispute_stale', 'high',
        `${b.reference}: dispute untouched for ${Math.floor(idleHours / 24)} day(s)`,
        'A disputed booking has had no activity. Funds and partner payouts stay frozen until it is settled.',
        'Assign an owner and contact both parties today.',
        '/admin/issues',
      ));
    }

    if (b.refund_status === 'pending_review' && idleHours >= t.refundStaleHigh) {
      out.push(draft(
        b, 'refund_stale', 'high',
        `${b.reference}: refund waiting for review for ${Math.floor(idleHours / 24)} day(s)`,
        'The guest is owed a decision on their refund.',
        'Review and process or decline the refund, then tell the guest.',
        '/admin/settlements',
      ));
    }
  }
  return out;
}
