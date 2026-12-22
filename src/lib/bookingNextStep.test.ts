import { describe, expect, it } from 'vitest';
import { bookingGroup, bookingNextStep, findStaysHref, guestStatusLabel, payByLabel, paymentTimeLeft, sortBookings } from './bookingNextStep';

const now = Date.parse('2026-12-22T12:00:00Z');
const soon = '2026-12-22T13:24:00Z';
const gone = '2026-12-22T11:00:00Z';
const booking = (status: string, extra = {}) => ({ status, check_in: '2027-01-05', check_out: '2027-01-08', ...extra });
const STATUSES = ['requested', 'checking', 'awaiting_payment', 'confirmed', 'completed', 'cancelled', 'expired', 'refunded', 'declined', 'disputed', 'no_show', 'something_new'];

describe('bookingNextStep', () => {
  it('gives every status a main action or says there is nothing to do', () => {
    for (const status of STATUSES) {
      for (const requiresConfirmation of [false, true]) {
        const step = bookingNextStep(booking(status, { payment_deadline: soon, requiresConfirmation }), now);
        expect(step.title || step.detail, status).not.toBe('');
        if (!step.action && !(requiresConfirmation && ['confirmed', 'completed'].includes(status))) {
          expect(step.detail, status).toMatch(/nothing to do/i);
        }
      }
    }
  });

  it('offers payment only while the window is open, and never for a price HAMLET still has to confirm', () => {
    expect(bookingNextStep(booking('awaiting_payment', { payment_deadline: soon }), now).action).toBe('pay');
    expect(bookingNextStep(booking('awaiting_payment', { payment_deadline: gone }), now).action).toBe('refresh');
    expect(bookingNextStep(booking('awaiting_payment', { requiresConfirmation: true }), now).action).toBeNull();
    for (const status of STATUSES.filter(s => s !== 'awaiting_payment')) {
      expect(bookingNextStep(booking(status), now).action, status).not.toBe('pay');
    }
  });

  it('promises no 2-hour window where none exists', () => {
    for (const status of STATUSES) {
      expect(bookingNextStep(booking(status, { requiresConfirmation: true }), now).detail).not.toMatch(/hours/);
    }
  });

  it('stops saying accepted once the time to pay has ended', () => {
    expect(guestStatusLabel(booking('awaiting_payment', { payment_deadline: soon }), now)).toBe('Accepted');
    expect(guestStatusLabel(booking('awaiting_payment', { payment_deadline: gone }), now)).toBe('Payment time ended');
  });

  it('counts down to check-in and stops offering the guide after the stay', () => {
    expect(bookingNextStep(booking('confirmed'), now).title).toContain('14 days');
    expect(bookingNextStep(booking('confirmed', { check_in: '2026-12-22' }), now).title).toBe('Check-in is today');
    expect(bookingNextStep(booking('confirmed', { check_in: '2026-12-01', check_out: '2026-12-03' }), now).action).toBeNull();
  });
});

describe('payment time', () => {
  it('shows the time left and flags the last minutes', () => {
    expect(paymentTimeLeft(soon, now)).toEqual({ text: '1 hr 24 min left to pay', urgent: false });
    expect(paymentTimeLeft('2026-12-22T12:09:30Z', now)).toEqual({ text: '9 min left to pay', urgent: true });
    expect(paymentTimeLeft(gone, now)).toBeNull();
    expect(paymentTimeLeft(null, now)).toBeNull();
  });
  it('states the deadline in Lagos time', () => {
    expect(payByLabel(soon)).toContain('14:24 Lagos time');
  });
});

describe('groups and order', () => {
  it('keeps waiting requests out of the group that needs payment', () => {
    expect(bookingGroup(booking('requested'), now)).toBe('waiting');
    expect(bookingGroup(booking('awaiting_payment', { payment_deadline: soon }), now)).toBe('pay');
    expect(bookingGroup(booking('awaiting_payment', { payment_deadline: gone }), now)).toBe('waiting');
  });
  it('puts the soonest payment first and closed bookings last', () => {
    const order = sortBookings([
      booking('cancelled'), booking('requested'), booking('confirmed'),
      booking('awaiting_payment', { payment_deadline: '2026-12-22T13:50:00Z' }),
      booking('awaiting_payment', { payment_deadline: soon }),
    ], now);
    expect(order.map(b => b.status)).toEqual(['awaiting_payment', 'awaiting_payment', 'confirmed', 'requested', 'cancelled']);
    expect((order[0] as { payment_deadline?: string }).payment_deadline).toBe(soon);
  });
  it('carries future dates into a new search', () => {
    expect(findStaysHref({ check_in: '2027-01-05', check_out: '2027-01-08', guest_count: 2 }, now)).toBe('/stays?checkIn=2027-01-05&checkOut=2027-01-08&guests=2');
    expect(findStaysHref({ check_in: '2026-01-05', check_out: '2026-01-08', guest_count: 2 }, now)).toBe('/stays');
  });
});
