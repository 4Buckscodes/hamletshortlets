import { createClient } from 'npm:@supabase/supabase-js@2';
import { TtlCache, clientKey, coalesce, createRateLimiter } from './guard.ts';
import { projectListing } from './projection.ts';
import { areaSearchTerms, likeEscape, normalizeSearch, type Search } from './search.ts';

/**
 * Public lookup of provider (RayProp) stays for the homepage, Explore Stays and the state list.
 *
 * It reads HAMLET's own copy (provider_listings, refreshed by rayprop-sync), so browsing makes no
 * live provider calls. Only if the copy has never been filled does it fall back to asking the
 * provider directly, and then with at most one call per search (never a multi-page scan).
 */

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

type Answer = { status: number; body: Record<string, unknown> };

const pageCache = new TtlCache<Answer>(120_000, 300);
const pageInflight = new Map<string, Promise<Answer>>();
const statesCache = new TtlCache<Answer>(300_000, 4);
const hasCopyCache = new TtlCache<boolean>(60_000, 2);
// Limits only work that is not already answered from memory. HAMLET's own servers make these calls
// for every visitor, so this is deliberately generous.
const searchLimit = createRateLimiter({ limit: 120, windowMs: 60_000 });

function tooMany(retryAfterSeconds: number) {
  return new Response(JSON.stringify({ ok: false, error: 'Too many searches. Please wait a moment and try again.' }), {
    status: 429,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': String(retryAfterSeconds) },
  });
}

const respond = (body: Record<string, unknown>, status = 200): Answer => ({ status, body });
const providerFailure = respond({ ok: false, error: 'The property catalogue could not be loaded. Please try again.' }, 502);

// ── HAMLET's own copy ────────────────────────────────────────────────────────────────────────

type Db = ReturnType<typeof createClient>;

async function copyHasListings(db: Db): Promise<boolean> {
  const known = hasCopyCache.get('has');
  if (known !== undefined) return known;
  const { count, error } = await db
    .from('provider_listings')
    .select('listing_id', { count: 'exact', head: true })
    .eq('provider', 'rayprop');
  const has = !error && (count ?? 0) > 0;
  if (!error) hasCopyCache.set('has', has);
  return has;
}

async function searchCopy(db: Db, search: Search): Promise<Answer> {
  const from = (search.page - 1) * search.limit;
  const to = from + search.limit - 1;

  let query = db.from('provider_listings').select('summary', { count: 'exact' }).eq('provider', 'rayprop');
  if (search.listingId) query = query.eq('listing_id', search.listingId);
  if (!search.listingId && search.state) query = query.ilike('state', likeEscape(search.state));
  if (!search.listingId && search.city) query = query.ilike('city', likeEscape(search.city));
  const terms = search.listingId ? [] : areaSearchTerms(search.neighborhood);
  if (terms.length > 0) {
    query = query.or(
      terms
        .map(raw => {
          const term = likeEscape(raw);
          return `neighborhood.ilike.%${term}%,city.ilike.%${term}%`;
        })
        .join(','),
    );
  }
  if (!search.listingId && search.bedrooms !== undefined && search.bedrooms > 0) query = query.gte('bedrooms', search.bedrooms);

  const { data, error, count } = await query.order('position', { ascending: true }).range(from, to);
  if (error) {
    console.error('Listing copy query failed', error.code ?? 'unknown');
    return providerFailure;
  }

  const total = count ?? 0;
  const hasMore = to + 1 < total;
  const listings = (data ?? []).map(row => (row as { summary: unknown }).summary);
  return respond({
    ok: true,
    environment: Deno.env.get('RAYPROP_API_KEY') ? 'live' : 'sandbox',
    source: 'copy',
    data: listings,
    returned: listings.length,
    page: search.page,
    limit: search.limit,
    has_more: hasMore,
    next_page: hasMore ? search.page + 1 : null,
    total_listings: total,
  });
}

async function statesFromCopy(db: Db): Promise<Array<{ name: string; listing_count: number }> | null> {
  const { data, error } = await db.rpc('provider_listing_states', { target_provider: 'rayprop' });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return data.map((row: { name: string; listing_count: number }) => ({ name: row.name, listing_count: Number(row.listing_count) }));
}

// ── Live fallback: only while the copy has never been filled ─────────────────────────────────

async function searchLive(key: string, search: Search): Promise<Answer> {
  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
  if (search.city) url.searchParams.set('city', search.city);
  if (search.state) url.searchParams.set('state', search.state);
  if (search.neighborhood) url.searchParams.set('neighborhood', search.neighborhood);
  if (search.bedrooms !== undefined) url.searchParams.set('bedrooms', String(search.bedrooms));
  url.searchParams.set('page', String(search.page));
  url.searchParams.set('limit', String(search.limit));

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const detail = typeof payload?.error?.message === 'string' ? payload.error.message
        : typeof payload?.message === 'string' ? payload.message
        : typeof payload?.error === 'string' ? payload.error : '';
      console.error('RayProp public catalogue request failed', upstream.status, String(detail).replace(/\s+/g, ' ').slice(0, 160));
      return providerFailure;
    }
    const listings = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.listings) ? payload.listings : [];
    const projected = listings.slice(0, search.limit).map((listing: Record<string, unknown>) => projectListing(listing));
    const hasMore = payload?.meta?.hasMore === true || (payload?.meta?.hasMore == null && projected.length === search.limit);
    return respond({
      ok: true,
      environment: Deno.env.get('RAYPROP_API_KEY') ? 'live' : 'sandbox',
      source: 'live',
      data: projected,
      returned: projected.length,
      page: search.page,
      limit: search.limit,
      has_more: hasMore,
      next_page: hasMore ? search.page + 1 : null,
      total_listings: typeof payload?.meta?.total === 'number' ? payload.meta.total : null,
    });
  } catch (error) {
    console.error('RayProp public catalogue connection failed', error instanceof Error ? error.name : 'unknown');
    return respond({ ok: false, error: 'The property catalogue could not be reached. Please try again.' }, 502);
  }
}

/** One live call, not a scan: the total number of Lagos listings, shown as a single state. */
async function statesLive(key: string): Promise<Answer> {
  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
  url.searchParams.set('state', 'Lagos');
  url.searchParams.set('page', '1');
  url.searchParams.set('limit', '1');
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) return respond({ ok: false, error: 'The state list could not be loaded. Please try again.' }, 502);
    const total = typeof payload?.meta?.total === 'number' ? payload.meta.total : 0;
    return respond({ ok: true, source: 'live', states: [{ name: 'Lagos', listing_count: total }] });
  } catch {
    return respond({ ok: false, error: 'The state list could not be loaded. Please try again.' }, 502);
  }
}

// ── Handler ──────────────────────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const providerKey = Deno.env.get('RAYPROP_API_KEY') ?? Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  const db = supabaseUrl && serviceKey
    ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;
  if (!db && !providerKey) return json({ ok: false, error: 'The property catalogue is temporarily unavailable.' }, 503);

  if (req.method === 'GET') {
    if (new URL(req.url).searchParams.get('resource') !== 'states') {
      return json({ ok: false, error: 'Unknown catalogue resource.' }, 404);
    }
    const kept = statesCache.get('states');
    if (kept) return json(kept.body, kept.status, 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600');

    const states = db ? await statesFromCopy(db) : null;
    if (states) {
      const answer = respond({ ok: true, source: 'copy', states });
      statesCache.set('states', answer);
      return json(answer.body, 200, 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600');
    }
    // Copy not filled yet: a single live call.
    if (!providerKey) return json({ ok: false, error: 'The state list is temporarily unavailable.' }, 503);
    const limited = searchLimit(clientKey(req));
    if (!limited.allowed) return tooMany(limited.retryAfterSeconds);
    const live = await statesLive(providerKey);
    if (live.status === 200) statesCache.set('states', live);
    return json(live.body, live.status, live.status === 200 ? undefined : 'no-store');
  }

  if (req.method !== 'POST') return json({ ok: false, error: 'POST or GET required.' }, 405);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid search request.' }, 400); }
  const search = normalizeSearch(input);

  // Identical searches within two minutes are answered from memory.
  const cacheKey = JSON.stringify(search);
  const cached = pageCache.get(cacheKey);
  if (cached) return json(cached.body, cached.status, 'public, max-age=60, s-maxage=60, stale-while-revalidate=120');
  const limited = searchLimit(clientKey(req));
  if (!limited.allowed) return tooMany(limited.retryAfterSeconds);

  const result = await coalesce(pageInflight, cacheKey, async () => {
    if (db && await copyHasListings(db)) {
      const fromCopy = await searchCopy(db, search);
      if (fromCopy.status === 200) pageCache.set(cacheKey, fromCopy);
      return fromCopy;
    }
    if (!providerKey) return respond({ ok: false, error: 'The property catalogue is temporarily unavailable.' }, 503);
    const live = await searchLive(providerKey, search);
    if (live.status === 200) pageCache.set(cacheKey, live);
    return live;
  });
  return json(result.body, result.status, result.status === 200 ? undefined : 'no-store');
});
