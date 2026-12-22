import { NextResponse } from 'next/server';
import { renderMarketingCard, type RenderedMarketingCard } from '@/lib/share-artwork';

export const runtime = 'nodejs';

/**
 * Public health check for the flyer painter. It draws one fixed sample flyer (no partner, guest or
 * listing data) and reports which renderer drew it, so the live deploy can be checked without
 * signing in: `x-flyer-renderer: native` is the fast painter, `next-og` the slower fallback.
 * The result is kept for ten minutes so repeated calls cannot be used to make the server draw
 * flyers over and over.
 */
const CACHE_TTL_MS = 10 * 60 * 1000;
let cached: { at: number; card: RenderedMarketingCard; ms: number } | null = null;
let inFlight: Promise<{ card: RenderedMarketingCard; ms: number }> | null = null;

const SAMPLE_STAY = {
  id: 'health-check',
  title: 'Sample shortlet apartment',
  area: 'Lagos',
  property_type: 'Apartment',
  bedrooms: 2,
  bathrooms: 2,
  capacity: 4,
  guest_nightly_ngn: 100000,
  image_urls: [] as string[],
  status: 'approved',
  verification: null,
};

async function drawSample() {
  const started = Date.now();
  const card = await renderMarketingCard(
    {
      stay: SAMPLE_STAY,
      cardType: 'guest',
      format: 'social',
      theme: 'midnight',
      targetUrl: 'https://hamlet.rest/',
    },
    'jpeg',
  );
  return { card, ms: Date.now() - started };
}

export async function GET() {
  try {
    if (!cached || Date.now() - cached.at > CACHE_TTL_MS) {
      inFlight ??= drawSample().finally(() => {
        inFlight = null;
      });
      const fresh = await inFlight;
      cached = { at: Date.now(), ...fresh };
    }
    const { card, ms } = cached;
    return NextResponse.json(
      { ok: true, renderer: card.renderer, mime: card.mime, bytes: card.buffer.length, drawMs: ms },
      { headers: { 'X-Flyer-Renderer': card.renderer, 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'The flyer painter could not draw the sample.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
