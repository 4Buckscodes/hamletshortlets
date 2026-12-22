import { hasEveryAmenity } from '@/lib/amenities';
import { isMainlandArea, matchesLagosAreaFilter } from '@/lib/areas';
import {
  getValidPublicGuestNightlyNgn,
  matchesAccommodationFilter,
  validatePriceRange,
  validateStayDates,
  type DiscoveryFilterState,
} from '@/lib/discovery';
import { HAMLET_DOMESTIC_MARKUP_RATE } from '@/lib/pricing';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/**
 * Applies the Explore Stays filter buttons to provider (RayProp) stays, the same way
 * filterAndSortApprovedStays does for HAMLET's own stays. It works on the stays already loaded
 * in the page, so changing a filter never costs another call to the provider.
 *
 * Dates: the provider's calendar cannot be checked for every stay at once, so the dates filter
 * removes stays whose minimum stay is longer than the trip. Exact availability is confirmed
 * on the stay's page and when the request is sent.
 */

/** Guest-facing nightly price in naira (provider prices are in kobo, plus HAMLET's guest fee). */
export function providerGuestNightlyNgn(stay: Pick<RayPropListingSummary, 'price_per_night'>): number | null {
  return typeof stay.price_per_night === 'number' && stay.price_per_night > 0
    ? Math.round((stay.price_per_night / 100) * (1 + HAMLET_DOMESTIC_MARKUP_RATE))
    : null;
}

export function providerStayKey(stay: RayPropListingSummary, index = 0): string {
  return stay.id || stay.unique_listing_id || `provider-${index}`;
}

function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000);
}

export function filterAndSortProviderStays(
  stays: ReadonlyArray<RayPropListingSummary>,
  filters: DiscoveryFilterState,
  options?: { todayIso?: string },
): RayPropListingSummary[] {
  const priceCheck = validatePriceRange(filters.minPriceInput, filters.maxPriceInput);
  if (!priceCheck.valid) return [];
  const dateCheck = validateStayDates(filters.checkIn, filters.checkOut, options?.todayIso);
  const tripNights = dateCheck.valid ? nightsBetween(filters.checkIn, filters.checkOut) : 0;

  const filtered = stays.filter(stay => {
    if (filters.state && (stay.state || '').trim().toLowerCase() !== filters.state.trim().toLowerCase()) {
      return false;
    }

    const city = (stay.city || '').trim();
    const neighbourhood = (stay.neighborhood || '').trim();
    const where = city || neighbourhood;

    if (filters.side === 'mainland' && !isMainlandArea(where)) return false;
    if (filters.side === 'island') {
      if (!where) return false;
      if (isMainlandArea(where)) return false;
    }

    if (
      filters.area.trim() &&
      !matchesLagosAreaFilter(
        { area: city, address: [neighbourhood, city, stay.state].filter(Boolean).join(', '), title: stay.title },
        filters.area,
      )
    ) {
      return false;
    }

    if (!matchesAccommodationFilter({ property_type: stay.property_category, bedrooms: stay.bedrooms }, filters.type)) {
      return false;
    }

    if (filters.minBedrooms > 0) {
      const beds = Math.max(0, Math.trunc(Number(stay.bedrooms ?? 0)));
      if (beds < filters.minBedrooms) return false;
    }

    if (filters.guests > 1) {
      const capacity = Math.max(0, Math.trunc(Number(stay.max_guests ?? 0)));
      if (capacity < filters.guests) return false;
    }

    if (!hasEveryAmenity(stay.amenities, filters.amenities)) return false;

    const nightly = getValidPublicGuestNightlyNgn(providerGuestNightlyNgn(stay));
    if (priceCheck.minPrice !== null && (nightly === null || nightly < priceCheck.minPrice)) return false;
    if (priceCheck.maxPrice !== null && (nightly === null || nightly > priceCheck.maxPrice)) return false;

    if (dateCheck.valid && typeof stay.minimum_stay === 'number' && stay.minimum_stay > tripNights) {
      return false;
    }

    return true;
  });

  if (filters.sort === 'price_asc' || filters.sort === 'price_desc') {
    const direction = filters.sort === 'price_asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const priceA = providerGuestNightlyNgn(a);
      const priceB = providerGuestNightlyNgn(b);
      // Unpriced stays always go last, in both directions.
      if ((priceA === null) !== (priceB === null)) return priceA === null ? 1 : -1;
      if (priceA !== null && priceB !== null && priceA !== priceB) return (priceA - priceB) * direction;
      return providerStayKey(a).localeCompare(providerStayKey(b));
    });
  }

  // 'recommended' and 'newest': the provider gives no ranking or listing date, so keep its order.
  return filtered;
}
