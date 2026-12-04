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
    // Explicitly project public catalogue fields; never forward arbitrary provider fields.
    const publicListings = listings.slice(0, 12).map((listing: Record<string, unknown>) => ({
      id: typeof listing.id === 'string' ? listing.id : undefined,
      unique_listing_id: typeof listing.unique_listing_id === 'string' ? listing.unique_listing_id : undefined,
      title: typeof listing.title === 'string' ? listing.title : undefined,
      city: typeof listing.city === 'string' ? listing.city : undefined,
      state: typeof listing.state === 'string' ? listing.state : undefined,
      neighborhood: typeof listing.neighborhood === 'string' ? listing.neighborhood : undefined,
      property_category: typeof listing.property_category === 'string' ? listing.property_category : undefined,
      bedrooms: typeof listing.bedrooms === 'number' ? listing.bedrooms : undefined,
      bathrooms: typeof listing.bathrooms === 'number' ? listing.bathrooms : undefined,
      max_guests: typeof listing.max_guests === 'number' ? listing.max_guests : undefined,
      price_per_night: typeof listing.price_per_night === 'number' ? listing.price_per_night : undefined,
      currency: typeof listing.currency === 'string' ? listing.currency : undefined,
      minimum_stay: typeof listing.minimum_stay === 'number' ? listing.minimum_stay : undefined,
      check_in_time: typeof listing.check_in_time === 'string' ? listing.check_in_time : undefined,
      check_out_time: typeof listing.check_out_time === 'string' ? listing.check_out_time : undefined,
      amenities: Array.isArray(listing.amenities)
        ? listing.amenities.filter((item): item is string => typeof item === 'string').slice(0, 30)
        : undefined,
      listing_images: Array.isArray(listing.listing_images)
        ? listing.listing_images.slice(0, 12).flatMap((item: unknown) => {
            if (!item || typeof item !== 'object') return [];
            const image = item as Record<string, unknown>;
            if (typeof image.image_url !== 'string') return [];
            return [{
              image_url: image.image_url,
              is_primary: typeof image.is_primary === 'boolean' ? image.is_primary : false,
            }];
          })
        : undefined,
    }));
    return json({
      ok: true,
      environment: 'sandbox',
      data: publicListings,
      returned: publicListings.length,
    });
  } catch (error) {
    console.error('RayProp public catalogue connection failed', error instanceof Error ? error.name : 'unknown');
    return json({ ok: false, error: 'The property catalogue could not be reached. Please try again.' }, 502);
  }
});
