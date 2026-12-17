import { TtlCache, clientKey, coalesce, createRateLimiter } from './guard.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

type Answer = { status: number; body: Record<string, unknown> };
const answerCache = new TtlCache<Answer>(30_000, 300);
const inflight = new Map<string, Promise<Answer>>();
// Counts only checks that would reach the provider; answers kept in memory are free.
const checkLimit = createRateLimiter({ limit: 30, windowMs: 60_000 });

const validDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);

  const key = Deno.env.get('RAYPROP_API_KEY') ?? Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!key) return json({ ok: false, error: 'Availability checking is temporarily unavailable.' }, 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }

  const listingId = typeof input.listing_id === 'string' ? input.listing_id.trim().slice(0, 80) : '';
  const checkIn = input.check_in;
  const checkOut = input.check_out;
  if (!listingId || !validDate(checkIn) || !validDate(checkOut) || checkOut <= checkIn) {
    return json({ ok: false, error: 'Choose a valid listing, check-in date and later check-out date.' }, 400);
  }

  const todayInLagos = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  if (checkIn < todayInLagos) {
    return json({ ok: false, error: 'Check-in date cannot be in the past.' }, 400);
  }

  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/availability');
  url.searchParams.set('listing_id', listingId);
  url.searchParams.set('check_in', checkIn);
  url.searchParams.set('check_out', checkOut);

  const respond = (body: Record<string, unknown>, status = 200): Answer => ({ status, body });
  const check = async (): Promise<Answer> => {
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const message = typeof payload?.error?.message === 'string' ? payload.error.message : 'Could not check these dates. Please try again.';
      return respond({ ok: false, error: message, upstream_status: upstream.status }, upstream.status >= 500 ? 502 : upstream.status);
    }

    // Return only availability primitives; never forward provider payloads that could contain private fields.
    const source = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
    const available = typeof source?.available === 'boolean' ? source.available
      : typeof source?.is_available === 'boolean' ? source.is_available
      : typeof payload?.available === 'boolean' ? payload.available
      : typeof payload?.is_available === 'boolean' ? payload.is_available
      : null;
    const status = typeof source?.status === 'string' ? source.status.slice(0, 40)
      : typeof payload?.status === 'string' ? payload.status.slice(0, 40)
      : null;
    return respond({ ok: true, available, status, check_in: checkIn, check_out: checkOut });
  } catch {
    return respond({ ok: false, error: 'Availability service could not be reached. Please try again.' }, 502);
  }
  };

  // The same dates for the same stay are answered from memory for 30 seconds.
  const cacheKey = `${listingId}|${checkIn}|${checkOut}`;
  const cached = answerCache.get(cacheKey);
  if (cached) return json(cached.body, cached.status);
  const limited = checkLimit(clientKey(req));
  if (!limited.allowed) {
    return new Response(JSON.stringify({ ok: false, error: 'Too many availability checks. Please wait a moment and try again.' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': String(limited.retryAfterSeconds) },
    });
  }
  const answer = await coalesce(inflight, cacheKey, async () => {
    const fresh = await check();
    if (fresh.status === 200) answerCache.set(cacheKey, fresh);
    return fresh;
  });
  return json(answer.body, answer.status);
});
