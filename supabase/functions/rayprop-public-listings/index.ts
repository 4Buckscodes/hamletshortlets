const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=120',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);

  const raypropKey = Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!raypropKey) return json({ ok: false, error: 'The property catalogue is temporarily unavailable.' }, 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid search request.' }, 400); }

  const clean = (value: unknown, fallback = '') =>
    typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, 60) : fallback;
  const city = clean(input.city, 'Lagos') || 'Lagos';
  const neighborhood = clean(input.neighborhood);
  const bedrooms = Number.isInteger(input.bedrooms) && Number(input.bedrooms) >= 0 && Number(input.bedrooms) <= 10
    ? Number(input.bedrooms) : undefined;

  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
  url.searchParams.set('city', city);
  if (neighborhood) url.searchParams.set('neighborhood', neighborhood);
  if (bedrooms !== undefined) url.searchParams.set('bedrooms', String(bedrooms));
  url.searchParams.set('limit', '12');

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': raypropKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      console.error('RayProp public catalogue request failed', upstream.status);
      return json({ ok: false, error: 'The property catalogue could not be loaded. Please try again.' }, 502);
    }
    const listings = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.listings) ? payload.listings : [];
    return json({
      ok: true,
      environment: 'sandbox',
      data: listings.slice(0, 12),
      returned: Math.min(listings.length, 12),
    });
  } catch (error) {
    console.error('RayProp public catalogue connection failed', error instanceof Error ? error.name : 'unknown');
    return json({ ok: false, error: 'The property catalogue could not be reached. Please try again.' }, 502);
  }
});
