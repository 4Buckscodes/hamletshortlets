import { createClient } from 'npm:@supabase/supabase-js@2';
import { availabilityFromProvider, newReference, parseExternalRequest } from './logic.ts';

/**
 * Creates a booking request for provider-backed (API) inventory.
 *
 * This is the only way such a request gets recorded: it signs the guest in, confirms the listing
 * and dates with the provider, and then writes through a database function that guests cannot
 * call themselves. Nothing here quotes, holds, reserves or charges anything with the provider.
 */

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);

  const token = (req.headers.get('Authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return json({ ok: false, error: 'Sign in to send a booking request.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const providerKey = Deno.env.get('RAYPROP_API_KEY') ?? Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!supabaseUrl || !serviceKey || !providerKey) {
    return json({ ok: false, error: 'Booking requests are temporarily unavailable.' }, 503);
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return json({ ok: false, error: 'Your session has expired. Sign in and try again.' }, 401);

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('role,account_status')
    .eq('id', auth.user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return json({ ok: false, error: 'We could not verify your account. Complete guest account setup and try again.' }, 403);
  }
  if (profile.role !== 'guest') return json({ ok: false, error: 'Booking requests require a guest account.' }, 403);
  if (profile.account_status && profile.account_status !== 'active') {
    return json({ ok: false, error: 'Your account is currently suspended. Contact HAMLET support.' }, 403);
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ ok: false, error: 'The booking request was not valid JSON.' }, 400);
  }
  const parsed = parseExternalRequest(raw);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
  const input = parsed.value;

  // Confirm with the provider that this listing exists and is free for these dates.
  const url = new URL('https://api.rayprop.io/functions/v1/complete-api/availability');
  url.searchParams.set('listing_id', input.listingId);
  url.searchParams.set('check_in', input.checkIn);
  url.searchParams.set('check_out', input.checkOut);

  let available: boolean | null;
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': providerKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return json(
        { ok: false, error: 'We could not check this stay for those dates. Refresh the listing and try again.' },
        upstream.status >= 500 ? 503 : 400,
      );
    }
    available = availabilityFromProvider(payload);
  } catch {
    return json({ ok: false, error: 'We could not reach the availability service. Please try again.' }, 503);
  }
  if (available === false) {
    return json({ ok: false, error: 'Those dates are no longer available. Please choose different dates.' }, 409);
  }

  const { data: rows, error: insertError } = await db.rpc('create_external_booking_request', {
    requested_guest_id: auth.user.id,
    requested_reference: newReference(crypto.getRandomValues(new Uint8Array(10))),
    requested_provider_listing_id: input.listingId,
    requested_property_title: input.title,
    requested_location_label: input.location,
    requested_check_in: input.checkIn,
    requested_check_out: input.checkOut,
    requested_guest_count: input.guests,
    requested_special_requests: input.specialRequests,
    requested_availability_status: available === true ? 'available' : 'needs_confirmation',
    requested_share_session_key: input.shareSessionKey,
    requested_share_token_input: input.shareToken,
  });
  const created = Array.isArray(rows) ? rows[0] : rows;
  if (insertError || !created) {
    const message = insertError?.message ?? '';
    // Limit messages are written for guests; everything else stays generic.
    const friendly = /open requests|Daily request limit/.test(message)
      ? message
      : 'We could not save your booking request. Please try again.';
    console.error('External booking request failed', insertError?.code ?? 'unknown');
    return json({ ok: false, error: friendly }, /open requests|Daily request limit/.test(message) ? 429 : 400);
  }

  return json({
    ok: true,
    request_id: created.request_id,
    reference: created.booking_reference,
    status: created.request_status,
  }, 201);
});
