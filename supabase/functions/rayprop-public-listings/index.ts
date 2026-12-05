import { TtlCache, clientKey, coalesce, createRateLimiter, stripInvisible } from './guard.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200, cacheControl = 'public, max-age=60, s-maxage=60, stale-while-revalidate=120') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
    },
  });
}

const pageCache = new TtlCache<{ status: number; body: Record<string, unknown> }>(120_000, 300);
const pageInflight = new Map<string, Promise<{ status: number; body: Record<string, unknown> }>>();
const statesCache = new TtlCache<Record<string, unknown>>(600_000, 4);
const statesInflight = new Map<string, Promise<Record<string, unknown>>>();
// Limits only calls that would reach the provider (answers kept in memory are never counted).
// HAMLET's own servers make these calls for every visitor, so this is deliberately generous.
const searchLimit = createRateLimiter({ limit: 120, windowMs: 60_000 });

function tooMany(retryAfterSeconds: number) {
  return new Response(JSON.stringify({ ok: false, error: 'Too many searches. Please wait a moment and try again.' }), {
    status: 429,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': String(retryAfterSeconds) },
  });
}

async function loadCatalogueStates(apiKey: string) {
  const counts = new Map<string, number>();
  let page = 1;
  let pagesRead = 0;
  let totalListings = 0;
  const pageSize = 100;
  const maxPages = 30;

  while (page <= maxPages) {
    const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
    url.searchParams.set('page', String(page));
    url.searchParams.set('limit', String(pageSize));

    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) throw new Error(`RayProp catalogue page ${page} returned ${upstream.status}`);

    const listings = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.listings) ? payload.listings : [];
    pagesRead += 1;
    totalListings += listings.length;

    for (const listing of listings) {
      if (!listing || typeof listing !== 'object') continue;
      const state = typeof listing.state === 'string' ? stripInvisible(listing.state).trim().replace(/[<>]/g, '').slice(0, 80) : '';
      if (state) counts.set(state, (counts.get(state) ?? 0) + 1);
    }

    const hasMore = payload?.meta?.hasMore;
    if (hasMore === false || listings.length === 0 || (hasMore !== true && listings.length < pageSize)) break;
    page += 1;
  }

  if (page > maxPages) throw new Error('RayProp catalogue pagination exceeded the safety limit.');

  return {
    states: [...counts.entries()]
      .map(([name, listing_count]) => ({ name, listing_count }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    total_listings_scanned: totalListings,
    pages_scanned: pagesRead,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const raypropKey = Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!raypropKey) return json({ ok: false, error: 'The property catalogue is temporarily unavailable.' }, 503);

  if (req.method === 'GET') {
    const url = new URL(req.url);
    if (url.searchParams.get('resource') !== 'states') {
      return json({ ok: false, error: 'Unknown catalogue resource.' }, 404);
    }
    const kept = statesCache.get('states');
    if (!kept) {
      const limited = searchLimit(clientKey(req));
      if (!limited.allowed) return tooMany(limited.retryAfterSeconds);
    }
    try {
      // The full scan reads up to 30 provider pages, so it is kept for ten minutes and shared.
      const result = kept
        ?? await coalesce(statesInflight, 'states', async () => {
          const fresh = await loadCatalogueStates(raypropKey);
          statesCache.set('states', fresh);
          return fresh;
        });
      return json({
        ok: true,
        source: 'rayprop',
        ...result,
        cached_for_seconds: 3600,
      }, 200, 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400');
    } catch (error) {
      console.error('RayProp state catalogue request failed', error instanceof Error ? error.message : 'unknown');
      const stale = statesCache.getStale('states');
      if (stale) {
        return json({ ok: true, source: 'rayprop', ...stale, cached_for_seconds: 60, stale: true }, 200, 'public, max-age=60, s-maxage=60');
      }
      return json({ ok: false, error: 'The state catalogue could not be loaded. Please try again.' }, 502, 'public, max-age=30, s-maxage=30');
    }
  }

  if (req.method !== 'POST') return json({ ok: false, error: 'POST or GET required.' }, 405);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid search request.' }, 400); }

  const clean = (value: unknown, fallback = '') =>
    typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, 80) : fallback;
  const state = clean(input.state);
  const city = state ? '' : clean(input.city);
  const neighborhood = clean(input.neighborhood);
  const bedrooms = Number.isInteger(input.bedrooms) && Number(input.bedrooms) >= 0 && Number(input.bedrooms) <= 10
    ? Number(input.bedrooms) : undefined;
  const page = Number.isInteger(input.page) && Number(input.page) >= 1 && Number(input.page) <= 30
    ? Number(input.page) : 1;
  const limit = Number.isInteger(input.limit) && Number(input.limit) >= 1 && Number(input.limit) <= 100
    ? Number(input.limit) : 100;

  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
  if (city) url.searchParams.set('city', city);
  if (state) url.searchParams.set('state', state);
  if (neighborhood) url.searchParams.set('neighborhood', neighborhood);
  if (bedrooms !== undefined) url.searchParams.set('bedrooms', String(bedrooms));
  url.searchParams.set('page', String(page));
  url.searchParams.set('limit', String(limit));

  const respond = (body: Record<string, unknown>, status = 200) => ({ status, body });
  const fetchPage = async (): Promise<{ status: number; body: Record<string, unknown> }> => {
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': raypropKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      console.error('RayProp public catalogue request failed', upstream.status);
      return respond({ ok: false, error: 'The property catalogue could not be loaded. Please try again.' }, 502);
    }
    const listings = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.listings) ? payload.listings : [];
    // Explicitly project public catalogue fields; never forward arbitrary provider fields.
    const publicListings = listings.slice(0, limit).map((listing: Record<string, unknown>) => ({
      id: typeof listing.id === 'string' ? stripInvisible(listing.id) : undefined,
      unique_listing_id: typeof listing.unique_listing_id === 'string' ? stripInvisible(listing.unique_listing_id) : undefined,
      title: typeof listing.title === 'string' ? stripInvisible(listing.title) : undefined,
      city: typeof listing.city === 'string' ? stripInvisible(listing.city) : undefined,
      state: typeof listing.state === 'string' ? stripInvisible(listing.state) : undefined,
      neighborhood: typeof listing.neighborhood === 'string' ? stripInvisible(listing.neighborhood) : undefined,
      property_category: typeof listing.property_category === 'string' ? stripInvisible(listing.property_category) : undefined,
      bedrooms: typeof listing.bedrooms === 'number' ? listing.bedrooms : undefined,
      bathrooms: typeof listing.bathrooms === 'number' ? listing.bathrooms : undefined,
      max_guests: typeof listing.max_guests === 'number' ? listing.max_guests : undefined,
      price_per_night: typeof listing.price_per_night === 'number' ? listing.price_per_night : undefined,
      currency: typeof listing.currency === 'string' ? stripInvisible(listing.currency) : undefined,
      minimum_stay: typeof listing.minimum_stay === 'number' ? listing.minimum_stay : undefined,
      check_in_time: typeof listing.check_in_time === 'string' ? stripInvisible(listing.check_in_time) : undefined,
      check_out_time: typeof listing.check_out_time === 'string' ? stripInvisible(listing.check_out_time) : undefined,
      amenities: Array.isArray(listing.amenities)
        ? listing.amenities.filter((item): item is string => typeof item === 'string').map(stripInvisible).slice(0, 30)
        : undefined,
      house_rules: Array.isArray(listing.house_rules)
        ? listing.house_rules.filter((item): item is string => typeof item === 'string').map(stripInvisible).slice(0, 30)
        : undefined,
      listing_images: Array.isArray(listing.listing_images)
        ? listing.listing_images.slice(0, 12).flatMap((item: unknown) => {
            if (!item || typeof item !== 'object') return [];
            const image = item as Record<string, unknown>;
            if (typeof image.image_url !== 'string') return [];
            return [{
              image_url: stripInvisible(image.image_url),
              is_primary: typeof image.is_primary === 'boolean' ? image.is_primary : false,
            }];
          })
        : undefined,
    }));
    return respond({
      ok: true,
      environment: 'sandbox',
      data: publicListings,
      returned: publicListings.length,
      page,
      limit,
      has_more: payload?.meta?.hasMore === true || (payload?.meta?.hasMore == null && publicListings.length === limit),
      next_page: payload?.meta?.hasMore === true || (payload?.meta?.hasMore == null && publicListings.length === limit) ? page + 1 : null,
      total_listings: typeof payload?.meta?.total === 'number' ? payload.meta.total : null,
    });
  } catch (error) {
    console.error('RayProp public catalogue connection failed', error instanceof Error ? error.name : 'unknown');
    return respond({ ok: false, error: 'The property catalogue could not be reached. Please try again.' }, 502);
  }
  };

  // Identical searches within two minutes are answered from memory and never reach the provider.
  const cacheKey = url.toString();
  const cached = pageCache.get(cacheKey);
  if (cached) return json(cached.body, cached.status, 'public, max-age=60, s-maxage=60, stale-while-revalidate=120');
  const limited = searchLimit(clientKey(req));
  if (!limited.allowed) return tooMany(limited.retryAfterSeconds);
  const result = await coalesce(pageInflight, cacheKey, async () => {
    const fresh = await fetchPage();
    if (fresh.status === 200) pageCache.set(cacheKey, fresh);
    return fresh;
  });
  return json(result.body, result.status, result.status === 200 ? undefined : 'no-store');
});
