import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Temporary, read-only preview diagnostic. Remove after upstream connectivity is confirmed.
export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get('token') !== 'hamlet-rayprop-preview-check-2026-12-05-8d1f4b7a') {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return NextResponse.json({ ok: false, error: 'Supabase public environment is missing.' }, { status: 503 });
  }

  const base = supabaseUrl.replace(/\/$/, '');
  const headers = {
    apikey: publishableKey,
    Authorization: `Bearer ${publishableKey}`,
    Accept: 'application/json',
  };

  const [listingsResponse, statesResponse] = await Promise.all([
    fetch(`${base}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'Lagos', page: 1, limit: 100 }),
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    }),
    fetch(`${base}/functions/v1/rayprop-public-listings?resource=states`, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    }),
  ]);

  const [listings, states] = await Promise.all([
    listingsResponse.json().catch(() => null),
    statesResponse.json().catch(() => null),
  ]);

  return NextResponse.json({
    ok: listingsResponse.ok && Boolean(listings?.ok),
    listings_http_status: listingsResponse.status,
    listings_returned: Array.isArray(listings?.data) ? listings.data.length : 0,
    listings_error: typeof listings?.error === 'string' ? listings.error : null,
    listings_environment: listings?.environment ?? null,
    states_http_status: statesResponse.status,
    states_count: Array.isArray(states?.states) ? states.states.length : 0,
    states: Array.isArray(states?.states) ? states.states : [],
    states_total_scanned: typeof states?.total_listings_scanned === 'number' ? states.total_listings_scanned : null,
    states_pages_scanned: typeof states?.pages_scanned === 'number' ? states.pages_scanned : null,
    states_error: typeof states?.error === 'string' ? states.error : null,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
