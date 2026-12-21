import { describe, expect, it } from 'vitest';
import { buildStayFile, canOpenStayFile, nightsBetween, type StayFileInput } from './stayFile';

const booking: StayFileInput['booking'] = {
  id: 'b1',
  reference: 'HM-2601-4471',
  check_in: '2027-01-08',
  check_out: '2027-01-11',
  guest_count: 2,
  status: 'confirmed',
  accommodation_subtotal: 144000,
  mandatory_total: 0,
  hamlet_guest_fee: 0,
  guest_total: 144000,
  refundable_deposit: 50000,
};

describe('stay file', () => {
  it('opens only for confirmed or completed bookings', () => {
    expect(canOpenStayFile('confirmed')).toBe(true);
    expect(canOpenStayFile('completed')).toBe(true);
    expect(canOpenStayFile('awaiting_payment')).toBe(false);
    expect(canOpenStayFile('requested')).toBe(false);
  });

  it('counts nights', () => {
    expect(nightsBetween('2027-01-08', '2027-01-11')).toBe(3);
    expect(nightsBetween('2027-01-11', '2027-01-08')).toBe(0);
  });

  it('holds the deposit on top of the stay total', () => {
    const file = buildStayFile({ booking, wayfinder: null });
    expect(file.ledger.total?.value).toMatch(/194,000/);
    expect(file.ledger.deposit).toBe(50000);
    expect(file.nights).toBe(3);
  });

  it('shows nothing it was not given', () => {
    const file = buildStayFile({ booking, wayfinder: null });
    expect(file.verification).toBeNull();
    expect(file.address).toBeNull();
    expect(file.contact).toBeNull();
    expect(file.arrival).toEqual([]);
    expect(file.codes.rows).toEqual([]);
  });

  it('never shows a failed or missing check as passed, and needs a verified date for the seal', () => {
    const file = buildStayFile({
      booking,
      wayfinder: { guide: { coordinates_checked: true, physically_visited: true, verified_at: '2026-12-13T10:00:00Z' } },
    });
    const done = Object.fromEntries(file.verification!.checks.map(c => [c.label, c.done]));
    expect(done['Visited in person']).toBe(true);
    expect(done['Photos checked']).toBe(false);
    expect(done['Pin and route checked']).toBe(false);
    const unverified = buildStayFile({ booking, wayfinder: { guide: { coordinates_checked: true } } });
    expect(unverified.verification).toBeNull();
  });

  it('keeps access codes hidden until the server unlocks them', () => {
    const locked = buildStayFile({
      booking,
      wayfinder: {
        has_sensitive_codes: true,
        codes_unlocked: false,
        codes_unlock_at: '2027-01-08T12:00:00Z',
        secrets: { gate_access_code: '1234' },
      },
    });
    expect(locked.codes.rows).toEqual([]);
    expect(locked.codes.unlockAt).toBe('2027-01-08T12:00:00Z');
    const open = buildStayFile({
      booking,
      wayfinder: { has_sensitive_codes: true, codes_unlocked: true, secrets: { gate_access_code: '1234' } },
    });
    expect(open.codes.rows).toEqual([{ label: 'Gate code', value: '1234' }]);
  });
});
