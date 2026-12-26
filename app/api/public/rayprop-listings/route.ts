import { NextResponse } from 'next/server';
import { toAreaLevelProviderListing } from '@/lib/publicLocation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function clean(value: unknown, maxLength = 80): string {
  return typeof value === 'string'
    ? value.trim().replace(/[<>]/g, '').slice(0, maxLength)
    : '';
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return NextResponse.json({ ok: false, error: 'The stay catalogue is temporarily unavailable.' }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid catalogue request.' }, { status: 400 });
  }

  const state = clean(input.state || 'Lagos');
  const neighborhood = clean(input.neighborhood);
  const page = Number.isInteger(input.page) && Number(input.page) >= 1 && Number(input.page) <= 30
    ? Number(input.page)
    : 1;
  const bedrooms = Number.isInteger(input.bedrooms) && Number(input.bedrooms) >= 0 && Number(input.bedrooms) <= 10
    ? Number(input.bedrooms)
    : undefined;

  if (!state) {
    return NextResponse.json({ ok: false, error: 'Choose a state to search.' }, { status: 400 });
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/functions/v1/rayprop-public-listings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey,
          Authorization: `Bearer ${publishableKey}`,
        },
        body: JSON.stringify({
          state,
          neighborhood: neighborhood || undefined,
          bedrooms: bedrooms && bedrooms > 0 ? bedrooms : undefined,
          page,
          limit: 100,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      },
    );

    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) {
      return NextResponse.json({
        ok: false,
        error: typeof payload?.error === 'string'
          ? payload.error
          : 'The stay catalogue could not be loaded. Please try again.',
      }, { status: response.status >= 500 ? 503 : 502 });
    }

    return NextResponse.json({
      ok: true,
      data: payload.data
        .filter((item: unknown): item is object => Boolean(item) && typeof item === 'object')
        .map(toAreaLevelProviderListing),
      page: typeof payload.page === 'number' ? payload.page : page,
      next_page: typeof payload.next_page === 'number' ? payload.next_page : null,
      has_more: payload.has_more === true,
      total_listings: typeof payload.total_listings === 'number' ? payload.total_listings : null,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({
      ok: false,
      error: 'The stay catalogue could not be reached. Please try again.',
    }, { status: 503 });
  }
}
