import { toAreaLevelProviderListing } from '@/lib/publicLocation';
import { hasProviderStayPhoto } from '@/lib/stayPhotos';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/** HAMLET area names that RayProp spells differently as a "city". */
const RAYPROP_CITY_FOR_AREA: Record<string, string> = { 'Lekki Phase 1': 'Lekki' };

/**
 * Drops records that are not shaped like a listing. One bad record from the partner must neither
 * break a page (and HAMLET's own stays with it) nor hide the good records around it.
 * The records kept carry area-level location only.
 */
export function wellFormedProviderStays(rows: unknown[]): RayPropListingSummary[] {
  const text = (value: unknown) => value === undefined || value === null || typeof value === 'string';
  return rows.filter((row): row is RayPropListingSummary => {
    if (!row || typeof row !== 'object') return false;
    const stay = row as Record<string, unknown>;
    return text(stay.title) && text(stay.state) && text(stay.city) && text(stay.neighborhood)
      && Array.isArray(stay.listing_images) && stay.listing_images.every(image => image && typeof image === 'object' && text((image as { image_url?: unknown }).image_url));
  }).map(toAreaLevelProviderListing);
}

/** Read-only RayProp catalogue. Partner inventory is never written into HAMLET property tables. */
export async function getRayPropPublicListings(
  filters: { state?: string; city?: string; neighborhood?: string } = {},
  limit = 12,
): Promise<RayPropListingSummary[]> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !publishableKey) return [];

  try {
    const response = await fetch(`${baseUrl}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      // RayProp "city" values are neighbourhoods (Yaba, Ikeja, Maryland...), so a city called
      // "Lagos" matches nothing. Search the whole state unless a specific city is asked for.
      body: JSON.stringify(
        filters.city
          ? { city: RAYPROP_CITY_FOR_AREA[filters.city] ?? filters.city, neighborhood: filters.neighborhood || undefined }
          : { state: filters.state || 'Lagos', neighborhood: filters.neighborhood || undefined },
      ),
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return [];
    const payload = await response.json();
    if (!payload?.ok || !(payload?.environment === 'sandbox' || payload?.environment === 'live') || !Array.isArray(payload.data)) return [];
    // The catalogue query is already scoped to Lagos. RayProp may label the returned state
    // as "Lagos", "Lagos State", or "Lagos, Nigeria"; do not silently drop valid homepage
    // inventory because of a display-format difference. Exclude only explicit non-Lagos states.
    const lagosOnly = wellFormedProviderStays(payload.data).filter(stay => {
      const state = (stay.state || '').trim().toLowerCase().replace(/,\s*nigeria$/, '').replace(/\s+state$/, '');
      return !state || state === 'lagos';
    });
    // A listing with no photo is not shown.
    return lagosOnly.filter(hasProviderStayPhoto).slice(0, limit);
  } catch {
    // A partner catalogue outage must never take HAMLET-owned inventory offline.
    return [];
  }
}


async function postCatalogue(body: Record<string, unknown>): Promise<{ data: RayPropListingSummary[]; total: number; hasMore: boolean } | null> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !publishableKey) return null;
  try {
    const response = await fetch(`${baseUrl}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
      body: JSON.stringify(body),
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload?.ok || !(payload?.environment === 'sandbox' || payload?.environment === 'live') || !Array.isArray(payload.data)) return null;
    return { data: wellFormedProviderStays(payload.data), total: Number(payload.total_listings) || 0, hasMore: payload.has_more === true };
  } catch {
    return null;
  }
}

/**
 * Partner stays for one Lagos guide. The catalogue files listings under city names (Gbagada, Ikeja,
 * Maryland...), so a guide that covers several of them asks for each and merges the answers.
 * Listings without a photo are left out, as everywhere else.
 */
export async function getRayPropAreaListings(cities: readonly string[], limit = 400): Promise<RayPropListingSummary[]> {
  // The catalogue answers up to 100 listings a page, so a busy city (Ikeja, Lekki) is read page by page.
  const readCity = async (city: string): Promise<RayPropListingSummary[]> => {
    const rows: RayPropListingSummary[] = [];
    for (let page = 1; page <= 6; page += 1) {
      const answer = await postCatalogue({ city, limit: 100, page });
      if (!answer) break;
      rows.push(...answer.data);
      if (!answer.hasMore) break;
    }
    return rows;
  };
  const answers = await Promise.all(cities.map(readCity));
  const seen = new Set<string>();
  const merged: RayPropListingSummary[] = [];
  for (const rows of answers) {
    for (const stay of rows) {
      if ((stay.state || '').trim().toLowerCase() !== 'lagos' || !hasProviderStayPhoto(stay)) continue;
      const key = stay.id || stay.unique_listing_id || '';
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      merged.push(stay);
    }
  }
  return merged.slice(0, limit);
}

/** How many partner stays the catalogue holds for each city, for the guide's listing counts. */
export async function getRayPropCityTotals(cities: readonly string[]): Promise<Record<string, number>> {
  const unique = [...new Set(cities)];
  const answers = await Promise.all(unique.map(city => postCatalogue({ city, limit: 1 })));
  const totals: Record<string, number> = {};
  unique.forEach((city, index) => { totals[city.toLowerCase()] = answers[index]?.total ?? 0; });
  return totals;
}
