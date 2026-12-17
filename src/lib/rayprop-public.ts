import { hasProviderStayPhoto } from '@/lib/stayPhotos';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/** Validate the public catalogue contract without coupling consumers to the provider credential mode. */
export function isRayPropCataloguePayload(
  payload: unknown,
): payload is { ok: true; data: RayPropListingSummary[]; total_listings?: number; has_more?: boolean; next_page?: number | null } {
  return Boolean(
    payload &&
    typeof payload === 'object' &&
    (payload as { ok?: unknown }).ok === true &&
    Array.isArray((payload as { data?: unknown }).data),
  );
}

/** HAMLET area names that RayProp spells differently as a "city". */
const RAYPROP_CITY_FOR_AREA: Record<string, string> = { 'Lekki Phase 1': 'Lekki' };

/** Read-only RayProp provider catalogue. Partner inventory is never written into HAMLET property tables. */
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
      body: JSON.stringify(
        filters.city
          ? { city: RAYPROP_CITY_FOR_AREA[filters.city] ?? filters.city, neighborhood: filters.neighborhood || undefined }
          : { state: filters.state || 'Lagos', neighborhood: filters.neighborhood || undefined },
      ),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!isRayPropCataloguePayload(payload)) return [];
    const lagosOnly = payload.data.filter(
      stay => (stay.state || '').trim().toLowerCase() === 'lagos',
    );
    return lagosOnly.filter(hasProviderStayPhoto).slice(0, limit);
  } catch {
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
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!isRayPropCataloguePayload(payload)) return null;
    return { data: payload.data, total: Number(payload.total_listings) || 0, hasMore: payload.has_more === true };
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
