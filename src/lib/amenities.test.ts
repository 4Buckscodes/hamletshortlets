import { describe, expect, it } from 'vitest';
import { AMENITY_FILTERS, amenityLabel, hasAmenity, hasEveryAmenity, parseAmenities, type AmenityId } from './amenities';
import { DEFAULT_DISCOVERY_FILTERS, buildDiscoverySearchParams, filterAndSortApprovedStays, getActiveFilterBadges, parseDiscoverySearchParams } from './discovery';
import { filterAndSortProviderStays } from './providerFilters';
import { AMENITY_PRESETS } from '@/components/forms/PropertyListingWizard';

const found = (label: string) => AMENITY_FILTERS.filter(a => hasAmenity([label], a.id)).map(a => a.id);

describe('amenity matching', () => {
  it.each<[string, AmenityId[]]>([
    ['electricity_24/7', ['power247']],
    ['24/7 Estate Power', ['power247']],
    ['24 hours inverter light', ['power247', 'backup']],
    ['backup_generator', ['backup']],
    ['Inverter Backup', ['backup']],
    ['pool', ['pool']],
    ['Swimming Pool', ['pool']],
    ['Gym Access', ['gym']],
    ['gated_secured_estate', ['gated']],
    ['Gated Security', ['gated']],
    ['security_cameras', ['cameras']],
    ['ps5', ['games']],
    ['pool table', ['games']],
    ['wifi', ['wifi']],
    ['Fibre Wi-Fi', ['wifi']],
    ['24 hours wifi', ['wifi']],
    ['air_conditioning', ['aircon']],
    ['Air conditioner', ['aircon']],
    ['dedicated_parking', ['parking']],
  ])('%s', (label, expected) => expect(found(label)).toEqual(expected));

  it('does not count things that only sound like the amenity', () => {
    for (const label of ['Generator for pumping water', 'Rechargeable solar fan', 'up_to_24hours_power', 'personal prepaid meter', 'en_suite_bedrooms', 'microwave']) {
      expect(found(label), label).toEqual([]);
    }
  });

  it('finds every filter-worthy preset partners can tick', () => {
    const notFilters = ['Dedicated Workspace', 'Fitted Kitchen', 'Smart TV', 'Washing Machine'];
    for (const preset of AMENITY_PRESETS.filter(p => !notFilters.includes(p))) expect(found(preset), preset).not.toEqual([]);
  });

  it('needs every chosen amenity, and an unlisted one never counts', () => {
    expect(hasEveryAmenity(['pool', 'gym'], ['pool', 'gym'])).toBe(true);
    expect(hasEveryAmenity(['pool'], ['pool', 'gym'])).toBe(false);
    expect(hasEveryAmenity(null, ['pool'])).toBe(false);
    expect(hasEveryAmenity(null, [])).toBe(true);
  });
});

describe('amenities in search', () => {
  const filters = { ...DEFAULT_DISCOVERY_FILTERS, amenities: ['pool', 'gym'] as AmenityId[] };

  it('survives a shared link and drops unknown names', () => {
    expect(buildDiscoverySearchParams(filters).get('amenities')).toBe('pool,gym');
    expect(parseDiscoverySearchParams({ amenities: 'gym,pool,<script>,helipad' }).amenities).toEqual(['pool', 'gym']);
    expect(parseAmenities(undefined)).toEqual([]);
  });

  it('gives each amenity its own removable badge', () => {
    expect(getActiveFilterBadges(filters)).toEqual([
      { key: 'amenity:pool', label: 'Swimming pool' },
      { key: 'amenity:gym', label: 'Gym' },
    ]);
  });

  it('filters outside stays', () => {
    const stays = [{ id: 'both', amenities: ['pool', 'gym', 'wifi'] }, { id: 'pool', amenities: ['pool'] }, { id: 'none' }];
    expect(filterAndSortProviderStays(stays, filters).map(s => s.id)).toEqual(['both']);
  });

  it('filters HAMLET stays', () => {
    const base = { status: 'approved', title: 'Stay', area: 'Ikate', bedrooms: 1, capacity: 2, guest_nightly_ngn: 90000 };
    const stays = [{ ...base, id: 'both', amenities: ['Swimming Pool', 'Gym Access'] }, { ...base, id: 'gym', amenities: ['Gym Access'] }];
    expect(filterAndSortApprovedStays(stays as unknown as Parameters<typeof filterAndSortApprovedStays>[0], filters).map(s => s.id)).toEqual(['both']);
  });
});

describe('amenityLabel', () => {
  it('turns listing codes into words and leaves typed text alone', () => {
    expect(amenityLabel('air_conditioning')).toBe('Air conditioning');
    expect(amenityLabel('electricity_24/7')).toBe('24/7 electricity');
    expect(amenityLabel('wifi')).toBe('Wi-Fi');
    expect(amenityLabel('Fibre Wi-Fi')).toBe('Fibre Wi-Fi');
  });
});
