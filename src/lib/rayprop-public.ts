import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/** Read-only RayProp sandbox catalogue. Partner inventory is never written into HAMLET property tables. */
export async function getRayPropPublicListings(filters: { city?: string; neighborhood?: string } = {}): Promise<RayPropListingSummary[]> {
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
      body: JSON.stringify({ city: filters.city || 'Lagos', neighborhood: filters.neighborhood || undefined }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return [];
    const payload = await response.json();
    if (!payload?.ok || payload?.environment !== 'sandbox' || !Array.isArray(payload.data)) return [];
    return payload.data.slice(0, 12) as RayPropListingSummary[];
  } catch {
    // A partner catalogue outage must never take HAMLET-owned inventory offline.
    return [];
  }
}
