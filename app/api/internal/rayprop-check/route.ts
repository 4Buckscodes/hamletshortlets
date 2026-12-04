import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Temporary read-only preview diagnostic; remove after pagination is confirmed.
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

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/rayprop-public-listings`;
  const headers = {
    'Content-Type': 'application/json',
    apikey: publishableKey,
    Authorization: `Bearer ${publishableKey}`,
  };

  const queryPage = async (page: number) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ state: 'Lagos', page, limit: 100 }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null);
    return {
      http_status: response.status,
      returned: Array.isArray(payload?.data) ? payload.data.length : 0,
      next_page: typeof payload?.next_page === 'number' ? payload.next_page : null,
      has_more: payload?.has_more === true,
      total_listings: typeof payload?.total_listings === 'number' ? payload.total_listings : null,
      sample: Array.isArray(payload?.data) ? payload.data.slice(0, 2).map((item: Record<string, unknown>) => ({
        title: typeof item.title === 'string' ? item.title : null,
        state: typeof item.state === 'string' ? item.state : null,
        city: typeof item.city === 'string' ? item.city : null,
      })) : [],
    };
  };

  try {
    const [pageOne, pageTwo] = await Promise.all([queryPage(1), queryPage(2)]);
    return NextResponse.json({
      ok: pageOne.http_status === 200 && pageTwo.http_status === 200,
      page_one: pageOne,
      page_two: pageTwo,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.name : 'Request failed',
    }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
