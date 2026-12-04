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
  try {
    const response = await fetch(`${base}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      body: JSON.stringify({ state: 'Lagos', page: 1, limit: 100 }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null);
    const data = Array.isArray(payload?.data) ? payload.data : [];
    return NextResponse.json({
      ok: response.ok && Boolean(payload?.ok),
      http_status: response.status,
      returned: data.length,
      page: payload?.page ?? null,
      limit: payload?.limit ?? null,
      has_more: payload?.has_more ?? null,
      next_page: payload?.next_page ?? null,
      total_listings: payload?.total_listings ?? null,
      error: typeof payload?.error === 'string' ? payload.error : null,
      sample: data.slice(0, 5).map((item: Record<string, unknown>) => ({
        title: typeof item.title === 'string' ? item.title : null,
        state: typeof item.state === 'string' ? item.state : null,
        city: typeof item.city === 'string' ? item.city : null,
        neighborhood: typeof item.neighborhood === 'string' ? item.neighborhood : null,
      })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.name : 'Request failed',
    }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
