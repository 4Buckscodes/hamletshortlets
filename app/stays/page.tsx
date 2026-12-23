import type { Metadata } from 'next';
import {
  parseDiscoverySearchParams,
  validateStayDates,
} from '@/lib/discovery';
import { JsonLd } from '@/components/seo/JsonLd';
import { PUBLIC_VIEW_SELECT, toPublicStayRecord, type PublicStayRecord } from '@/lib/next-supabase';
import { prioritiseIkateProperties } from '@/lib/property-priority';
import { lagosIsoDateOffset } from '@/lib/pricing';
import { wellFormedProviderStays } from '@/lib/rayprop-public';
import { shuffle } from '@/lib/shuffle';
import { hasOwnStayPhoto, hasProviderStayPhoto } from '@/lib/stayPhotos';
import {
  buildPropertyListingPageSchema,
  buildPublicPageMetadata,
} from '@/lib/structured-data';
import { getPublicSupabase } from '@/lib/supabase-public';
import { SiteFooter, SiteHeader } from '@/components/site/SiteShell';
import { StaysExplorer } from './stays-explorer';

export const dynamic = 'force-dynamic';

/** HAMLET's own stays wait for the partner catalogue at most this long. It normally answers in under 1.5 s. */
const PARTNER_TIMEOUT_MS = 5000;

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Shortlets in Lagos',
  description:
    'Browse shortlets across Lagos Island and Mainland. Filter by area, dates, guests and amenities, then request your stay through HAMLET.',
  pathname: '/stays',
});

export default async function StaysCataloguePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const flatParams: Record<string, string | undefined> = {};
  for (const [key, val] of Object.entries(rawParams)) {
    flatParams[key] = Array.isArray(val) ? val[0] : val;
  }

  const initialFilters = parseDiscoverySearchParams(flatParams);
  const db = getPublicSupabase();

  let approvedStays: PublicStayRecord[] = [];
  let rayPropStays: import('@/components/site/DiscoveryMarketplace').RayPropListingSummary[] = [];
  let rayPropStates: Array<{ name: string; listing_count: number }> = [];
  let rayPropNextPage: number | null = null;
  let rayPropTotal: number | null = null;
  let queryError = false;
  let initialUnavailableIds: string[] | null = null;
  let availabilitySupported = true;

  if (db) {
    const { data, error } = await db
      .from('public_properties')
      .select(PUBLIC_VIEW_SELECT)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      queryError = true;
    } else {
      // New random order on every visit, so the same HAMLET stays are not always first.
      approvedStays = shuffle(
        prioritiseIkateProperties(
          (data ?? []).map(row => toPublicStayRecord(row as Record<string, unknown>)).filter(hasOwnStayPhoto),
        ),
      );
    }

    const dateCheck = validateStayDates(
      initialFilters.checkIn,
      initialFilters.checkOut,
      lagosIsoDateOffset(0),
    );
    if (!queryError && approvedStays.length > 0 && dateCheck.valid) {
      const { data: unavailableData, error: rpcError } = await db.rpc(
        'get_unavailable_property_ids',
        {
          requested_check_in: initialFilters.checkIn,
          requested_check_out: initialFilters.checkOut,
        },
      );
      if (rpcError) {
        availabilitySupported = false;
      } else {
        initialUnavailableIds = Array.isArray(unavailableData)
          ? unavailableData.map(id => String(id))
          : [];
      }
    }
  }

  // Public provider inventory is requested independently from the larger state catalogue.
  // A slow state scan must never prevent the stays themselves from appearing.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (supabaseUrl && publishableKey) {
    const base = supabaseUrl.replace(/\/$/, '');
    const headers = {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    };

    const [loadedStates, loadedListings] = await Promise.all([
      (async (): Promise<Array<{ name: string; listing_count: number }>> => {
        try {
          const response = await fetch(`${base}/functions/v1/rayprop-public-listings?resource=states`, {
            method: 'GET',
            headers,
            next: { revalidate: 3600 },
            signal: AbortSignal.timeout(PARTNER_TIMEOUT_MS),
          });
          if (!response.ok) return [];
          const payload = await response.json();
          if (!payload?.ok || !Array.isArray(payload.states)) return [];
          return payload.states.filter((item: unknown): item is { name: string; listing_count: number } =>
            Boolean(
              item &&
              typeof item === 'object' &&
              typeof (item as { name?: unknown }).name === 'string' &&
              typeof (item as { listing_count?: unknown }).listing_count === 'number',
            ),
          );
        } catch {
          return [];
        }
      })(),
      (async (): Promise<{
        data: import('@/components/site/DiscoveryMarketplace').RayPropListingSummary[];
        nextPage: number | null;
        total: number | null;
      }> => {
        try {
          const response = await fetch(`${base}/functions/v1/rayprop-public-listings`, {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              state: initialFilters.state || 'Lagos',
              page: 1,
              limit: 100,
              neighborhood: initialFilters.area || undefined,
              bedrooms: initialFilters.minBedrooms > 0 ? initialFilters.minBedrooms : undefined,
            }),
            next: { revalidate: 120 },
            signal: AbortSignal.timeout(PARTNER_TIMEOUT_MS),
          });
          if (!response.ok) return { data: [], nextPage: null, total: null };
          const payload = await response.json();
          if (payload?.ok && (payload?.environment === 'sandbox' || payload?.environment === 'live') && Array.isArray(payload.data)) {
            return {
              data: wellFormedProviderStays(payload.data),
              nextPage: typeof payload.next_page === 'number' ? payload.next_page : null,
              total: typeof payload.total_listings === 'number' ? payload.total_listings : null,
            };
          }
          return { data: [], nextPage: null, total: null };
        } catch {
          return { data: [], nextPage: null, total: null };
        }
      })(),
    ]);
    rayPropStates = loadedStates;
    // New random order on every visit, so the same partner stays are not always first.
    rayPropStays = shuffle(loadedListings.data.filter(hasProviderStayPhoto));
    rayPropNextPage = loadedListings.nextPage;
    rayPropTotal = loadedListings.total;
  }

  const staysPageSchema = buildPropertyListingPageSchema({ approvedStays });

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-stays-jsonld" data={staysPageSchema} />

      <main className="hm-main" style={{ flex: 1 }}>
        <section className="hm-stays-head" aria-labelledby="stays-title">
          <div className="hm-shell">
            <h1 id="stays-title">Find a shortlet in Lagos</h1>
            <p>Availability and price confirmed before you pay.</p>
          </div>
        </section>

        <div className="hm-shell hm-section-tight">
          <StaysExplorer
            // A new search from elsewhere on this page (voice, a menu link) starts from the new filters.
            key={JSON.stringify(initialFilters)}
            approvedStays={approvedStays}
            rayPropStays={rayPropStays}
            rayPropNextPage={rayPropNextPage}
            rayPropTotal={rayPropTotal}
            rayPropStates={rayPropStates}
            initialFilters={initialFilters}
            initialUnavailableIds={initialUnavailableIds}
            availabilitySupported={availabilitySupported}
            queryError={queryError}
          />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
