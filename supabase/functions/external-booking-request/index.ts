import { createClient } from 'npm:@supabase/supabase-js@2';
import { newReference, parseExternalRequest } from './logic.ts';

/**
 * Creates a request for provider-backed inventory.
 *
 * Browsing and request submission do not call RayProp availability. Provider inventory is
 * discovery data, not a live availability guarantee. The request is recorded as needing
 * confirmation so HAMLET operations can obtain an explicit provider response before any hold,
 * guest payment, or reservation is attempted.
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

  const token = (req.headers.get('Authorization') ?? '').match(/^Bearer\\s+(.+)$/i)?.[1]?.trim();
  if (!token) return json({ ok: false, error: 'Sign in to send a booking request.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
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
    requested_availability_status: 'needs_confirmation',
    requested_share_session_key: input.shareSessionKey,
    requested_share_token_input: input.shareToken,
  });
  const created = Array.isArray(rows) ? rows[0] : rows;
  if (insertError || !created) {
    const message = insertError?.message ?? '';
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
    availability: 'pending_confirmation',
    message: 'Your request has been received. HAMLET will confirm availability before asking you to pay.',
  }, 201);
});
