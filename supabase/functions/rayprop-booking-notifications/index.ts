import { createClient } from 'npm:@supabase/supabase-js@2';
import { renderRayPropBookingRequest } from './messages.ts';

interface Runtime {
  env: { get(name: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
}
const runtime = (globalThis as unknown as { Deno?: Runtime }).Deno;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

if (runtime) runtime.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);
  const supplied = req.headers.get('x-hamlet-internal-secret')?.trim() ?? '';
  const expected = runtime.env.get('HAMLET_INTERNAL_DISPATCH_SECRET')?.trim() ?? '';
  const url = runtime.env.get('SUPABASE_URL') ?? '';
  const serviceKey = runtime.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const db = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  let authorized = expected.length >= 32 && supplied.length >= 32 && equal(expected, supplied);
  if (!authorized && db && supplied.length >= 32) {
    const { data, error } = await db.rpc('verify_hamlet_email_dispatch_secret', { candidate_secret: supplied });
    authorized = !error && data === true;
  }
  if (!authorized) return json({ ok: false, error: 'Unauthorized.' }, 401);

  const resendKey = runtime.env.get('RESEND_API_KEY')?.trim() ?? '';
  const sender = runtime.env.get('RESEND_FROM_EMAIL')?.trim() ?? '';
  const recipient = runtime.env.get('RAYPROP_BOOKING_EMAIL')?.trim() ?? '';
  if (!db || !resendKey || !sender || !recipient || /[\r\n]/.test(sender + recipient)) {
    return json({ ok: false, error: 'RayProp email dispatch is not configured. No queue items were claimed.' }, 503);
  }

  let batchLimit = 20;
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const body = JSON.parse(raw);
      if (typeof body.batchLimit === 'number' && Number.isFinite(body.batchLimit)) batchLimit = Math.max(1, Math.min(30, Math.trunc(body.batchLimit)));
    }
  } catch { return json({ ok: false, error: 'Invalid JSON.' }, 400); }

  const { data: jobs, error: claimError } = await db.rpc('claim_rayprop_booking_notifications', { batch_limit: batchLimit });
  if (claimError) return json({ ok: false, error: 'Could not claim RayProp notification jobs.' }, 500);
  let sent = 0;
  let failed = 0;
  for (const job of jobs ?? []) {
    try {
      const [{ data: request, error: requestError }, { data: source, error: sourceError }] = await Promise.all([
        db.from('external_booking_requests').select('id,reference,property_title,location_label,guest_id,check_in,check_out,guest_count,special_requests').eq('id', job.request_id).single(),
        db.from('external_booking_request_sources').select('provider_listing_id').eq('request_id', job.request_id).single(),
      ]);
      if (requestError || sourceError || !request || !source) throw new Error('Booking request details could not be loaded.');
      const [{ data: profile }, { data: authUser }] = await Promise.all([
        db.from('profiles').select('full_name,phone').eq('id', request.guest_id).single(),
        db.auth.admin.getUserById(request.guest_id),
      ]);
      const guestEmail = authUser?.user?.email ?? '';
      if (!profile || !guestEmail || !authUser?.user?.email_confirmed_at) throw new Error('Guest contact details are incomplete.');
      const rendered = renderRayPropBookingRequest({
        reference: request.reference,
        propertyTitle: request.property_title,
        location: request.location_label,
        checkIn: request.check_in,
        checkOut: request.check_out,
        guestCount: request.guest_count,
        guestName: profile.full_name || 'HAMLET guest',
        guestEmail,
        guestPhone: profile.phone,
        guestNote: request.special_requests,
        adminUrl: 'https://hamlet.rest/admin/communications',
      });
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + resendKey,
          'content-type': 'application/json',
          'idempotency-key': 'hamlet-rayprop-request-' + job.request_id,
        },
        body: JSON.stringify({ from: sender, to: [recipient], subject: rendered.subject, html: rendered.html, text: rendered.text }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json().catch(() => ({})) as { id?: string; message?: string };
      if (!response.ok || !result.id) throw new Error(result.message || 'Resend rejected the notification (HTTP ' + response.status + ').');
      const { error: completeError } = await db.rpc('complete_rayprop_booking_notification', {
        target_id: job.id, next_status: 'sent', message_id: result.id,
      });
      if (completeError) throw new Error('Email accepted but queue status could not be updated. Idempotency protects retries.');
      sent += 1;
    } catch (error) {
      failed += 1;
      const message = (error instanceof Error ? error.message : 'Notification delivery failed.')
        .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]').replace(/re_[A-Za-z0-9_]+/g, '[REDACTED]').replace(/[\r\n\t]+/g, ' ').slice(0, 450);
      await db.rpc('complete_rayprop_booking_notification', {
        target_id: job.id, next_status: 'failed', error_detail: message,
        retry_after_seconds: Math.min(60 * (2 ** Math.max(0, Number(job.attempt_count) - 1)), 3600),
      });
    }
  }
  return json({ ok: failed === 0, processed: (jobs ?? []).length, sent, failed, whatsapp: 'blocked_until_provider_configuration' });
});
