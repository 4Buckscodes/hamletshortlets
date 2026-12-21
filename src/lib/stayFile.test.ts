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

  it('shows host essentials and quirks only with a sign-off date, but always shows house rules', () => {
    const host = {
      house_rules: ['No parties', '  '],
      essentials: [
        { key: 'power' as const, headline: 'Grid and inverter', note: 'Inverter lasts 8 hours.', status: 'warn' as const, status_label: 'Mostly steady' },
        { key: 'water' as const, headline: '' },
      ],
      quirks: ['Pump runs at 6 am', ''],
      places: [{ category: 'eat', name: 'Mama Cass', distance_label: '10 min by car' }, { category: 'eat', name: ' ' }],
    };
    const unsigned = buildStayFile({ booking, wayfinder: null, host });
    expect(unsigned.essentials).toEqual([]);
    expect(unsigned.quirks).toEqual([]);
    expect(unsigned.hostSignedOff).toBeNull();
    expect(unsigned.houseRules).toEqual(['No parties']);

    const signed = buildStayFile({ booking, wayfinder: null, host: { ...host, signed_off_at: '2026-12-20T10:00:00Z' } });
    expect(signed.essentials).toHaveLength(1);
    expect(signed.essentials[0]).toMatchObject({ label: 'Power', chip: { tone: 'warn', text: 'Mostly steady' } });
    expect(signed.quirks).toEqual(['Pump runs at 6 am']);
    expect(signed.hostSignedOff).toMatch(/2026/);
    expect(signed.places).toEqual([
      { category: 'eat', categoryLabel: 'Eat', name: 'Mama Cass', note: null, distance: '10 min by car' },
    ]);
  });
});
