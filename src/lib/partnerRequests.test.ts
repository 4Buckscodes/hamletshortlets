import { describe, expect, it } from 'vitest';
import { askedAgo, comingUp, hasPendingExtension, lagosDate, minutesLeft, nightsBetween, partnerBookingGroup, sortNeedsReply, type PartnerBooking } from './partnerRequests';

const now = Date.parse('2026-12-22T12:00:00Z');
const today = '2026-12-22';
const inMinutes = (m: number) => new Date(now + m * 60_000).toISOString();
const booking = (over: Partial<PartnerBooking>): PartnerBooking => ({
  id: 'a', reference: 'HMT-1', property_id: 'p', check_in: '2027-01-05', check_out: '2027-01-08', guest_count: 2,
  accommodation_subtotal: 240000, guest_total: 303000, refundable_deposit: 0, special_requests: null,
  status: 'requested', payment_deadline: null, created_at: inMinutes(-60), ...over,
});

describe('partner booking groups', () => {
  it('puts new requests and live requests for more time under "needs reply"', () => {
    expect(partnerBookingGroup(booking({}), now, today)).toBe('needs');
    expect(partnerBookingGroup(booking({ status: 'checking' }), now, today)).toBe('needs');
    const more = booking({ status: 'awaiting_payment', payment_extension_status: 'requested', payment_deadline: inMinutes(10) });
    expect(hasPendingExtension(more, now)).toBe(true);
    expect(partnerBookingGroup(more, now, today)).toBe('needs');
  });

  it('stops asking about more time once the deadline has passed', () => {
    const late = booking({ status: 'awaiting_payment', payment_extension_status: 'requested', payment_deadline: inMinutes(-1) });
    expect(partnerBookingGroup(late, now, today)).toBe('upcoming');
    expect(comingUp([late], now, today)).toEqual([]);
  });

  it('archives finished and closed bookings', () => {
    for (const status of ['completed', 'declined', 'expired', 'cancelled']) {
      expect(partnerBookingGroup(booking({ status }), now, today)).toBe('past');
    }
    expect(partnerBookingGroup(booking({ status: 'confirmed', check_out: '2026-12-21' }), now, today)).toBe('past');
  });

  it('orders by what runs out, then by who has waited longest', () => {
    const recent = booking({ id: 'recent', created_at: inMinutes(-5) });
    const oldest = booking({ id: 'oldest', created_at: inMinutes(-500) });
    const more = booking({ id: 'more', status: 'awaiting_payment', payment_extension_status: 'requested', payment_deadline: inMinutes(9), created_at: inMinutes(-1) });
    expect(sortNeedsReply([recent, oldest, more], now).map(b => b.id)).toEqual(['more', 'oldest', 'recent']);
  });

  it('lists coming stays soonest first', () => {
    const later = booking({ id: 'later', status: 'confirmed', check_in: '2027-02-01', check_out: '2027-02-03' });
    const sooner = booking({ id: 'sooner', status: 'confirmed' });
    expect(comingUp([later, sooner, booking({})], now, today).map(b => b.id)).toEqual(['sooner', 'later']);
  });
});

describe('partner booking words', () => {
  it('says how long a guest has waited, and nothing when unknown', () => {
    expect(askedAgo(inMinutes(-1), now)).toBe('just now');
    expect(askedAgo(inMinutes(-25), now)).toBe('25 min ago');
    expect(askedAgo(inMinutes(-60), now)).toBe('1 hour ago');
    expect(askedAgo(inMinutes(-60 * 50), now)).toBe('2 days ago');
    expect(askedAgo(null, now)).toBe('');
  });

  it('rounds the time left up and never goes below zero', () => {
    expect(minutesLeft(inMinutes(24.2), now)).toBe(25);
    expect(minutesLeft(inMinutes(-3), now)).toBe(0);
    expect(minutesLeft(null, now)).toBe(0);
  });

  it('counts nights and uses the Lagos date', () => {
    expect(nightsBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(lagosDate(Date.parse('2026-12-22T23:30:00Z'))).toBe('2026-12-23');
  });
});
