/** Where a guest's booking stands and the one thing they can do about it. Shared by the booking card and its tests. */

export type BookingAction = 'pay' | 'refresh' | 'guide' | 'feedback' | 'find' | null;
export type BookingGroup = 'pay' | 'waiting' | 'upcoming' | 'past' | 'closed';

export type NextStepBooking = {
  status: string;
  check_in: string;
  check_out: string;
  payment_deadline?: string | null;
  /** The final price is confirmed by HAMLET first; these requests have no online payment or payment timer. */
  requiresConfirmation?: boolean;
};

export type NextStep = {
  /** Left empty when the status label already says it. */
  title: string;
  detail: string;
  /** The single main button, or null when there is nothing to do. */
  action: BookingAction;
  /** Current step of the four-step timeline (0 to 3; 4 when all are done), or null when the booking has left that path. */
  step: number | null;
};

/** Today's date in Lagos, where every stay is. */
export function lagosToday(nowMs: number) {
  return new Date(nowMs + 3_600_000).toISOString().slice(0, 10);
}

/** True once the 2-hour payment deadline has passed (checkout can no longer start). */
export function paymentWindowClosed(deadline: string | null | undefined, nowMs: number) {
  if (!deadline) return false;
  const when = new Date(deadline).getTime();
  return !Number.isNaN(when) && when <= nowMs;
}

/** "1 hr 24 min left to pay", or null when there is no readable deadline or it has passed. */
export function paymentTimeLeft(deadline: string | null | undefined, nowMs: number) {
  const when = deadline ? new Date(deadline).getTime() : NaN;
  if (Number.isNaN(when) || when <= nowMs) return null;
  const minutes = Math.floor((when - nowMs) / 60000);
  const left =
    minutes < 1 ? 'Less than a minute' : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
  return { text: `${left} left to pay`, urgent: minutes < 20 };
}

/** "Pay by Tue, 22 Dec, 14:58 Lagos time", with the guest's own time only when it differs. */
export function payByLabel(deadline: string) {
  const when = new Date(deadline);
  const clock = (timeZone?: string) => when.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  const day = when.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });
  const lagos = clock('Africa/Lagos');
  const local = clock();
  return `Pay by ${day}, ${lagos} Lagos time${local === lagos ? '' : ` (${local} your time)`}`;
}

export function bookingGroup(booking: NextStepBooking, nowMs: number): BookingGroup {
  switch (booking.status) {
    case 'awaiting_payment':
      // Past the deadline there is nothing the guest can pay, only a check to wait for.
      return booking.requiresConfirmation || paymentWindowClosed(booking.payment_deadline, nowMs) ? 'waiting' : 'pay';
    case 'requested':
    case 'checking':
    case 'disputed':
      return 'waiting';
    case 'cancelled':
    case 'expired':
    case 'refunded':
    case 'declined':
      return 'closed';
    case 'confirmed':
      return booking.check_out >= lagosToday(nowMs) ? 'upcoming' : 'past';
    default:
      return 'past';
  }
}

const GROUP_ORDER: BookingGroup[] = ['pay', 'upcoming', 'waiting', 'past', 'closed'];

/** Payments first (soonest deadline first), then upcoming stays by check-in, then the rest as given (newest first). */
export function sortBookings<T extends NextStepBooking>(bookings: T[], nowMs: number): T[] {
  return bookings
    .map(booking => ({ booking, group: bookingGroup(booking, nowMs) }))
    .sort((a, b) => {
      if (a.group !== b.group) return GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group);
      if (a.group === 'pay') return (a.booking.payment_deadline || '9').localeCompare(b.booking.payment_deadline || '9');
      if (a.group === 'upcoming') return a.booking.check_in.localeCompare(b.booking.check_in);
      return 0;
    })
    .map(entry => entry.booking);
}

function arrivalTitle(checkIn: string, today: string) {
  const days = Math.round((Date.parse(checkIn) - Date.parse(today)) / 86_400_000);
  if (days > 1) return `You’re booked. ${days} days to go`;
  if (days === 1) return 'You’re booked. Check-in is tomorrow';
  if (days === 0) return 'Check-in is today';
  return 'Enjoy your stay';
}

const GUEST_LABELS: Record<string, string> = {
  requested: 'Waiting for reply', checking: 'Dates being checked', awaiting_payment: 'Accepted', confirmed: 'Confirmed',
  expired: 'Payment time ran out', disputed: 'Under review', no_show: 'No-show',
};

/** Short status for the guest's own list; null means use the shared label. */
export function guestStatusLabel(booking: NextStepBooking, nowMs: number) {
  if (booking.status === 'awaiting_payment' && paymentWindowClosed(booking.payment_deadline, nowMs)) return 'Payment time ended';
  if (booking.requiresConfirmation && ['requested', 'checking'].includes(booking.status)) return 'Being confirmed';
  return GUEST_LABELS[booking.status] ?? null;
}

export function bookingNextStep(booking: NextStepBooking, nowMs: number): NextStep {
  const outside = Boolean(booking.requiresConfirmation);
  switch (booking.status) {
    case 'requested':
    case 'checking':
      return {
        title: '',
        detail: outside ? 'Nothing to do yet. HAMLET confirms your dates and the final price before you pay.' : 'Nothing to do yet. If the partner accepts, you have 2 hours to pay.',
        action: null,
        step: 1,
      };
    case 'awaiting_payment':
      if (outside) return { title: 'Your dates are accepted', detail: 'Nothing to do yet. HAMLET will confirm the final price.', action: null, step: 2 };
      return paymentWindowClosed(booking.payment_deadline, nowMs)
        ? { title: '', detail: 'If you paid, we are verifying it. If not, the dates will be released.', action: 'refresh', step: 2 }
        : { title: 'Pay to confirm your stay', detail: '', action: 'pay', step: 2 };
    case 'confirmed': {
      const today = lagosToday(nowMs);
      return booking.check_out < today
        ? { title: 'Your stay has ended', detail: 'Nothing to do.', action: null, step: null }
        : { title: arrivalTitle(booking.check_in, today), detail: '', action: outside ? null : 'guide', step: 4 };
    }
    case 'completed':
      return { title: 'How was your stay?', detail: '', action: outside ? null : 'feedback', step: null };
    case 'declined':
      return { title: '', detail: 'Other stays may be open for your dates.', action: 'find', step: null };
    case 'expired':
      return { title: '', detail: 'The dates were released. If you did pay, report an issue under More.', action: 'find', step: null };
    case 'cancelled':
      return { title: '', detail: 'Nothing to do.', action: null, step: null };
    case 'refunded':
      return { title: '', detail: 'Nothing to do.', action: null, step: null };
    case 'disputed':
      return { title: '', detail: 'HAMLET is reviewing this booking. Nothing to do for now.', action: null, step: null };
    case 'no_show':
      return { title: '', detail: 'Nothing to do. If this is wrong, report an issue under More.', action: null, step: null };
    default:
      return { title: '', detail: 'Nothing to do.', action: null, step: null };
  }
}

/** Stays open for the same dates, or the plain list when those dates have started. */
export function findStaysHref(booking: { check_in: string; check_out: string; guest_count: number }, nowMs: number) {
  if (booking.check_in < lagosToday(nowMs)) return '/stays';
  return `/stays?${new URLSearchParams({ checkIn: booking.check_in, checkOut: booking.check_out, guests: String(booking.guest_count) })}`;
}
