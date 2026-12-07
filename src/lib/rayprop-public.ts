import { hasProviderStayPhoto } from '@/lib/stayPhotos';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/** HAMLET area names that RayProp spells differently as a "city". */
const RAYPROP_CITY_FOR_AREA: Record<string, string> = { 'Lekki Phase 1': 'Lekki' };

/** Read-only RayProp sandbox catalogue. Partner inventory is never written into HAMLET property tables. */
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
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return [];
    const payload = await response.json();
    if (!payload?.ok || payload?.environment !== 'sandbox' || !Array.isArray(payload.data)) return [];
    // HAMLET launches in Lagos only; a state search can still return other states' stays.
    const lagosOnly = (payload.data as RayPropListingSummary[]).filter(
      stay => (stay.state || '').trim().toLowerCase() === 'lagos',
    );
    // A listing with no photo is not shown.
    return lagosOnly.filter(hasProviderStayPhoto).slice(0, limit);
  } catch {
    // A partner catalogue outage must never take HAMLET-owned inventory offline.
    return [];
  }
}
