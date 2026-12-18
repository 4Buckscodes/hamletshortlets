import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);

  const token = (req.headers.get('Authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return json({ ok: false, error: 'Sign in as a HAMLET administrator.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const raypropKey = Deno.env.get('RAYPROP_API_KEY') ?? Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!supabaseUrl || !serviceKey || !raypropKey) {
    return json({ ok: false, error: 'The RayProp connection is not configured on the server yet.' }, 503);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ ok: false, error: 'Your session has expired. Sign in again.' }, 401);

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role,account_status')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (profileError) return json({ ok: false, error: 'Could not verify administrator access.' }, 500);
  if (profile?.role !== 'admin' || profile.account_status !== 'active') {
    return json({ ok: false, error: 'Administrator access required.' }, 403);
  }

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid JSON body.' }, 400); }

  const city = typeof input.city === 'string' ? input.city.trim().slice(0, 60) : 'Lagos';
  const neighborhood = typeof input.neighborhood === 'string' ? input.neighborhood.trim().slice(0, 60) : '';
  const bedrooms = Number.isInteger(input.bedrooms) && Number(input.bedrooms) >= 0 && Number(input.bedrooms) <= 10
    ? Number(input.bedrooms) : undefined;
  const limit = Number.isInteger(input.limit) ? Math.min(20, Math.max(1, Number(input.limit))) : 20;

  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
  if (city) url.searchParams.set('city', city);
  if (neighborhood) url.searchParams.set('neighborhood', neighborhood);
  if (bedrooms !== undefined) url.searchParams.set('bedrooms', String(bedrooms));
  url.searchParams.set('limit', String(limit));

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': raypropKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      console.error('RayProp listings request failed', upstream.status);
      return json({ ok: false, error: 'The property catalogue could not be loaded. Please try again.' }, 502);
    }
    const data = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.listings) ? payload.listings : [];
    return json({
      ok: true,
      data,
      meta: payload?.meta ?? null,
      environment: Deno.env.get('RAYPROP_API_KEY') ? 'live' : 'sandbox',
      returned: data.length,
    });
  } catch (error) {
    console.error('RayProp connection failed', error instanceof Error ? error.name : 'unknown');
    return json({ ok: false, error: 'Could not connect to the property catalogue. Please try again.' }, 502);
  }
});
