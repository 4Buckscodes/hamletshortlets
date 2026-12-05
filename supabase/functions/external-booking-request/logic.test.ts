import { describe, expect, it } from 'vitest';
import { availabilityFromProvider, cleanLabel, newReference, parseExternalRequest } from './logic';

const base = {
  listing_id: 'abc_123-XY',
  title: 'Lekki Terrace Apartment',
  location: 'Lekki Phase 1, Lagos',
  check_in: '2026-12-20',
  check_out: '2026-12-23',
  guests: 2,
};
const TODAY = '2026-12-05';

describe('parseExternalRequest', () => {
  it('accepts a normal request and trims the optional fields', () => {
    const result = parseExternalRequest({ ...base, special_requests: '  Late arrival  ', share_token: 'ABCD1234' }, TODAY);
    expect(result).toMatchObject({ ok: true, value: { listingId: 'abc_123-XY', guests: 2, specialRequests: 'Late arrival', shareToken: 'abcd1234' } });
  });

  it('rejects unusable listing ids and missing titles', () => {
    expect(parseExternalRequest({ ...base, listing_id: 'a b' }, TODAY)).toMatchObject({ ok: false });
    expect(parseExternalRequest({ ...base, listing_id: '../x' }, TODAY)).toMatchObject({ ok: false });
    expect(parseExternalRequest({ ...base, title: '  <>  ' }, TODAY)).toMatchObject({ ok: false });
  });

  it('rejects past, reversed, impossible and over-long stays', () => {
    expect(parseExternalRequest({ ...base, check_in: '2026-12-01', check_out: '2026-12-03' }, TODAY)).toMatchObject({ ok: false });
    expect(parseExternalRequest({ ...base, check_out: base.check_in }, TODAY)).toMatchObject({ ok: false });
    expect(parseExternalRequest({ ...base, check_in: '2026-02-30' }, TODAY)).toMatchObject({ ok: false });
    expect(parseExternalRequest({ ...base, check_out: '2027-03-01' }, TODAY)).toMatchObject({ ok: false });
  });

  it('rejects unreasonable guest counts', () => {
    for (const guests of [0, 21, 1.5, 'x', null]) {
      expect(parseExternalRequest({ ...base, guests }, TODAY)).toMatchObject({ ok: false });
    }
  });

  it('rejects bodies that are not objects', () => {
    for (const bad of [null, 'x', 5, []]) expect(parseExternalRequest(bad, TODAY)).toMatchObject({ ok: false });
  });
});

describe('helpers', () => {
  it('cleans labels', () => {
    expect(cleanLabel('  A <b>nice</b>\n\tflat  ', 50)).toBe('A bnice/b flat');
    expect(cleanLabel(5, 10)).toBe('');
    expect(cleanLabel('x'.repeat(300), 180)).toHaveLength(180);
  });

  it('strips hidden characters from titles and notes', () => {
    expect(cleanLabel('Studio Apa\u200B\u200Crtment\uFEFF in Mende', 180)).toBe('Studio Apartment in Mende');
    const parsed = parseExternalRequest({ ...base, title: 'Lekki\u200B Terrace\u202E Flat' }, TODAY);
    expect(parsed).toMatchObject({ ok: true, value: { title: 'Lekki Terrace Flat' } });
  });

  it('reads availability from the provider reply in either shape', () => {
    expect(availabilityFromProvider({ data: { available: false } })).toBe(false);
    expect(availabilityFromProvider({ is_available: true })).toBe(true);
    expect(availabilityFromProvider({ data: { status: 'x' } })).toBeNull();
    expect(availabilityFromProvider(null)).toBeNull();
  });

  it('builds references that the database accepts', () => {
    const ref = newReference(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 255]));
    expect(ref).toMatch(/^HML-[A-Z0-9]{10}$/);
  });
});
