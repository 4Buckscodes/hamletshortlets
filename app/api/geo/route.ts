import { NextRequest, NextResponse } from 'next/server';
import { detectUserCurrency } from '@/lib/currency-detect';
import { createExchangeRateReader } from '@/lib/exchange-rates';

const readRates = createExchangeRateReader({
  fetch: (input, init) => fetch(input, init),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});

/**
 * Lightweight automatic currency detection endpoint using platform edge geo headers
 * (`x-vercel-ip-country` on Vercel, `cf-ipcountry` behind Cloudflare) with safe
 * fallback to `Accept-Language`. Keeps static pages cacheable while giving
 * international and Lagos visitors accurate automatic currency display.
 *
 * It also carries the current exchange rates, so a visitor abroad sees the right price first time. Visitors in
 * Nigeria see naira and need none.
 */
export async function GET(request: NextRequest) {
  const rawCountry =
    request.headers.get('x-vercel-ip-country') ||
    request.headers.get('cf-ipcountry') ||
    null;

  const country = rawCountry ? rawCountry.trim().toUpperCase().slice(0, 2) : null;
  const acceptLanguage = request.headers.get('accept-language') || '';
  const locales = acceptLanguage
    .split(',')
    .map(part => part.split(';')[0]?.trim())
    .filter((item): item is string => Boolean(item));

  const currency = detectUserCurrency({
    countryCode: country,
    locales,
  });

  const inNigeria = country === 'NG';
  const rates = inNigeria ? [] : await readRates();

  return NextResponse.json(
    {
      country,
      currency,
      rates,
    },
    {
      headers: {
        // Without rates the next page should ask again.
        'Cache-Control': inNigeria ? 'private, max-age=3600' : rates.length > 0 ? 'private, max-age=600' : 'no-store',
        Vary: 'x-vercel-ip-country, cf-ipcountry, accept-language',
      },
    },
  );
}
