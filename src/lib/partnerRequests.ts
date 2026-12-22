/** What a partner's bookings need from them, shared by the overview and the booking requests page. */

export interface PartnerBooking {
  id: string;
  reference: string;
  property_id: string;
  check_in: string;
  check_out: string;
  guest_count: number;
  accommodation_subtotal: number;
  guest_total: number;
  refundable_deposit: number;
  special_requests: string | null;
  status: string;
  payment_deadline: string | null;
  payment_extension_status?: 'requested' | 'approved' | 'declined' | null;
  created_at?: string | null;
  properties?: { title?: string; area?: string } | null;
  profiles?: { full_name?: string; phone?: string } | null;
}

export const PARTNER_BOOKING_SELECT =
  'id,reference,property_id,check_in,check_out,guest_count,accommodation_subtotal,guest_total,refundable_deposit,special_requests,status,payment_deadline,payment_extension_status,created_at,properties(title,area),profiles!bookings_guest_id_fkey(full_name,phone)';

export type PartnerBookingGroup = 'needs' | 'upcoming' | 'past';

/** The guest asked for more time to pay and the current deadline has not passed. */
export function hasPendingExtension(b: PartnerBooking, nowMs: number): boolean {
  return (
    b.status === 'awaiting_payment' &&
    b.payment_extension_status === 'requested' &&
    Boolean(b.payment_deadline) &&
    new Date(b.payment_deadline as string).getTime() > nowMs
  );
}

export function partnerBookingGroup(b: PartnerBooking, nowMs: number, today: string): PartnerBookingGroup {
  if (['requested', 'checking'].includes(b.status) || hasPendingExtension(b, nowMs)) return 'needs';
  return ['awaiting_payment', 'confirmed'].includes(b.status) && b.check_out >= today ? 'upcoming' : 'past';
}

/** Requests for more time first (they run out), then the guest who has waited longest. */
export function sortNeedsReply(list: PartnerBooking[], nowMs: number): PartnerBooking[] {
  const deadline = (b: PartnerBooking) => (hasPendingExtension(b, nowMs) ? Date.parse(b.payment_deadline as string) : Infinity);
  const asked = (b: PartnerBooking) => Date.parse(b.created_at || '') || 0;
  return [...list].sort((a, b) => {
    const [da, db] = [deadline(a), deadline(b)];
    return da === db ? asked(a) - asked(b) : da - db;
  });
}

/** Stays still to come or in progress, soonest first. */
export function comingUp(list: PartnerBooking[], nowMs: number, today: string): PartnerBooking[] {
  return list
    .filter(b => partnerBookingGroup(b, nowMs, today) === 'upcoming')
    .filter(b => b.status === 'confirmed' || (Boolean(b.payment_deadline) && Date.parse(b.payment_deadline as string) > nowMs))
    .sort((a, b) => a.check_in.localeCompare(b.check_in));
}

/** "just now", "25 min ago", "3 hours ago", "2 days ago"; empty when the time is unknown. */
export function askedAgo(createdAt: string | null | undefined, nowMs: number): string {
  const at = Date.parse(createdAt || '');
  if (Number.isNaN(at)) return '';
  const minutes = Math.max(0, Math.floor((nowMs - at) / 60_000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, Math.round((b - a) / 86_400_000));
}

/** Minutes left on a payment hold, for a guest who needs an answer before it ends. */
export function minutesLeft(deadline: string | null, nowMs: number): number {
  return Math.max(0, Math.ceil((Date.parse(deadline || '') - nowMs) / 60_000)) || 0;
}

export function formatStayDates(checkIn: string, checkOut: string): string {
  const fmt = (iso: string) => {
    const date = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(date.getTime())
      ? iso
      : date.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  };
  return `${fmt(checkIn)} – ${fmt(checkOut)}`;
}

export function lagosTime(iso: string): string {
  return new Date(iso).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
}

/** Time alone; the hold is at most a few hours away. */
export function lagosClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
}

/** Today's date in Lagos as YYYY-MM-DD, whatever the device's time zone. */
export function lagosDate(nowMs: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(nowMs));
}

export const naira = (n: number | string | null | undefined) => `₦${Number(n || 0).toLocaleString('en-NG')}`;
