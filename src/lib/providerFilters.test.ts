import { describe, expect, it } from 'vitest';
import { DEFAULT_DISCOVERY_FILTERS, type DiscoveryFilterState } from './discovery';
import { filterAndSortProviderStays, providerGuestNightlyNgn } from './providerFilters';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

const TODAY = '2026-12-05';
const stay = (over: Partial<RayPropListingSummary> & { id: string }): RayPropListingSummary => ({
  title: `Stay ${over.id}`,
  state: 'Lagos',
  city: 'Yaba',
  neighborhood: 'Sabo',
  property_category: 'Apartment',
  bedrooms: 2,
  max_guests: 4,
  price_per_night: 5_000_000, // ₦50,000 provider price, in kobo
  minimum_stay: 1,
  ...over,
});
const f = (over: Partial<DiscoveryFilterState> = {}): DiscoveryFilterState => ({ ...DEFAULT_DISCOVERY_FILTERS, ...over });
const ids = (list: RayPropListingSummary[]) => list.map(s => s.id);

const stays = [
  stay({ id: 'yaba2', city: 'Yaba', bedrooms: 2, max_guests: 4, price_per_night: 5_000_000 }),
  stay({ id: 'ikoyi1', city: 'Ikoyi', neighborhood: 'Old Ikoyi', bedrooms: 1, max_guests: 2, price_per_night: 9_000_000, property_category: 'Studio' }),
  stay({ id: 'lekki3', city: 'Lekki', neighborhood: 'Lekki Phase 1', bedrooms: 3, max_guests: 6, price_per_night: 12_000_000 }),
  stay({ id: 'abuja', state: 'FCT', city: 'Abuja', neighborhood: 'Wuse', bedrooms: 2 }),
  stay({ id: 'noprice', city: 'Surulere', neighborhood: 'Aguda', price_per_night: undefined }),
  stay({ id: 'minstay5', city: 'Yaba', minimum_stay: 5 }),
];

describe('providerGuestNightlyNgn', () => {
  it('converts kobo to naira and adds the 20% guest fee', () => {
    expect(providerGuestNightlyNgn({ price_per_night: 5_000_000 })).toBe(60_000);
    expect(providerGuestNightlyNgn({ price_per_night: 0 })).toBeNull();
    expect(providerGuestNightlyNgn({})).toBeNull();
  });
});

describe('filterAndSortProviderStays', () => {
  it('returns everything with default filters', () => {
    expect(ids(filterAndSortProviderStays(stays, f(), { todayIso: TODAY }))).toEqual(ids(stays));
  });

  it('filters by state', () => {
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos' }), { todayIso: TODAY }))).not.toContain('abuja');
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'FCT' }), { todayIso: TODAY }))).toEqual(['abuja']);
  });

  it('filters by island or mainland side', () => {
    const lagos = f({ state: 'Lagos' });
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, side: 'mainland' }, { todayIso: TODAY }))).toEqual(['yaba2', 'noprice', 'minstay5']);
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, side: 'island' }, { todayIso: TODAY }))).toEqual(['ikoyi1', 'lekki3']);
  });

  it('filters by area, including groups', () => {
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', area: 'Yaba' }), { todayIso: TODAY }))).toEqual(['yaba2', 'minstay5']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', area: 'Ikoyi' }), { todayIso: TODAY }))).toEqual(['ikoyi1']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', area: 'Lagos Mainland' }), { todayIso: TODAY }))).toEqual(['yaba2', 'noprice', 'minstay5']);
  });

  it('filters by bedrooms and guests', () => {
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', minBedrooms: 3 }), { todayIso: TODAY }))).toEqual(['lekki3']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', guests: 5 }), { todayIso: TODAY }))).toEqual(['lekki3']);
  });

  it('filters by accommodation type', () => {
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', type: 'studio' }), { todayIso: TODAY }))).toEqual(['ikoyi1']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', type: '3_plus_bed' }), { todayIso: TODAY }))).toEqual(['lekki3']);
  });

  it('filters by guest price range and excludes unpriced stays when a range is set', () => {
    // guest prices: yaba2 60,000 / ikoyi1 108,000 / lekki3 144,000
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', minPriceInput: '100000', maxPriceInput: '150000' }), { todayIso: TODAY }))).toEqual(['ikoyi1', 'lekki3']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', maxPriceInput: '70000' }), { todayIso: TODAY }))).toEqual(['yaba2', 'minstay5']);
  });

  it('returns nothing for an impossible price range', () => {
    expect(filterAndSortProviderStays(stays, f({ minPriceInput: '200000', maxPriceInput: '100000' }), { todayIso: TODAY })).toEqual([]);
  });

  it('drops stays whose minimum stay is longer than the trip when dates are chosen', () => {
    const trip = f({ state: 'Lagos', area: 'Yaba', checkIn: '2026-12-10', checkOut: '2026-12-13' });
    expect(ids(filterAndSortProviderStays(stays, trip, { todayIso: TODAY }))).toEqual(['yaba2']);
    const long = f({ state: 'Lagos', area: 'Yaba', checkIn: '2026-12-10', checkOut: '2026-12-16' });
    expect(ids(filterAndSortProviderStays(stays, long, { todayIso: TODAY }))).toEqual(['yaba2', 'minstay5']);
  });

  it('ignores incomplete or past dates instead of hiding stays', () => {
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', area: 'Yaba', checkIn: '2026-12-10' }), { todayIso: TODAY }))).toEqual(['yaba2', 'minstay5']);
    expect(ids(filterAndSortProviderStays(stays, f({ state: 'Lagos', area: 'Yaba', checkIn: '2026-11-01', checkOut: '2026-11-02' }), { todayIso: TODAY }))).toEqual(['yaba2', 'minstay5']);
  });

  it('sorts by price in both directions with unpriced stays last', () => {
    const lagos = f({ state: 'Lagos' });
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, sort: 'price_asc' }, { todayIso: TODAY }))).toEqual(['minstay5', 'yaba2', 'ikoyi1', 'lekki3', 'noprice']);
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, sort: 'price_desc' }, { todayIso: TODAY }))).toEqual(['lekki3', 'ikoyi1', 'minstay5', 'yaba2', 'noprice']);
  });

  it('keeps the provider order for recommended and newest', () => {
    const lagos = f({ state: 'Lagos' });
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, sort: 'recommended' }, { todayIso: TODAY }))).toEqual(['yaba2', 'ikoyi1', 'lekki3', 'noprice', 'minstay5']);
    expect(ids(filterAndSortProviderStays(stays, { ...lagos, sort: 'newest' }, { todayIso: TODAY }))).toEqual(['yaba2', 'ikoyi1', 'lekki3', 'noprice', 'minstay5']);
  });
});

describe('area tiles on provider stays', () => {
  it('keeps Shomolu stays that the provider files under Gbagada', () => {
    const shomolu = { ...stays[0], id: 'sh1', state: 'Lagos', city: 'Gbagada', neighborhood: 'Shomolu', title: 'Quiet flat' };
    const pedro = { ...stays[0], id: 'sh2', state: 'Lagos', city: 'Gbagada', neighborhood: 'Pedro', title: 'Pedro flat' };
    const yaba = { ...stays[0], id: 'sh3', state: 'Lagos', city: 'Yaba', neighborhood: 'Yaba', title: 'Yaba flat' };
    const out = filterAndSortProviderStays([shomolu, pedro, yaba], { ...f(), area: 'Shomolu' }, { todayIso: TODAY });
    expect(ids(out)).toEqual(['sh1', 'sh2']);
  });
});
