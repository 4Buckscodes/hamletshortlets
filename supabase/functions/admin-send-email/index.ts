import { createClient } from 'npm:@supabase/supabase-js@2';
import { resolveAdminSender } from './sender.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function response(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function validEmail(value: unknown): value is string {
  return typeof value === 'string' &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    !/[\r\n<>]/.test(value);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return response({ ok: false, error: 'POST required.' }, 405);

  const authorization = req.headers.get('Authorization') ?? '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return response({ ok: false, error: 'Sign in as a HAMLET administrator to send email.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const resendKey = Deno.env.get('RESEND_API_KEY') ?? '';
  const sender = resolveAdminSender(
    Deno.env.get('RESEND_OUTREACH_FROM_EMAIL'),
    Deno.env.get('RESEND_FROM_EMAIL'),
  );
  const replyTo = Deno.env.get('RESEND_REPLY_TO_EMAIL') ?? '';

  if (!supabaseUrl || !serviceKey || !resendKey || !sender) {
    return response({ ok: false, error: 'Email sending is not fully configured on the server. Contact the system administrator.' }, 503);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) return response({ ok: false, error: 'Your session is invalid or expired. Sign in again.' }, 401);
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role,account_status')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError) return response({ ok: false, error: 'Could not verify administrator permissions.' }, 500);
  if (profile?.role !== 'admin' || profile?.account_status !== 'active') {
    return response({ ok: false, error: 'Administrator access required.' }, 403);
  }

  let payload: { to?: unknown; subject?: unknown; text?: unknown };
  try {
    payload = await req.json();
  } catch {
    return response({ ok: false, error: 'Request body must be valid JSON.' }, 400);
  }

  const to = typeof payload.to === 'string' ? payload.to.trim() : '';
  const subject = typeof payload.subject === 'string' ? payload.subject.trim() : '';
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!validEmail(to)) return response({ ok: false, error: 'Enter one valid recipient email address.' }, 400);
  if (!subject || subject.length > 180 || /[\r\n]/.test(subject)) {
    return response({ ok: false, error: 'Subject is required and must be 180 characters or fewer.' }, 400);
  }
  if (text.length < 10 || text.length > 10000) {
    return response({ ok: false, error: 'Message must be between 10 and 10,000 characters.' }, 400);
  }

  const emailPayload: Record<string, unknown> = {
    from: sender.from,
    to: [to],
    subject,
    text,
  };
  if (validEmail(replyTo)) emailPayload.reply_to = replyTo;

  try {
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(emailPayload),
    });
    const result = await resendResponse.json().catch(() => ({})) as { id?: string; message?: string; name?: string };
    if (!resendResponse.ok || !result.id) {
      console.error('Resend send failed', resendResponse.status, result.name ?? 'provider_error');
      return response({ ok: false, error: result.message || 'Resend could not accept this email.' }, 502);
    }
    // Record who sent what to whom. Best effort: the email is already sent, so a logging
    // failure must not turn into a failed response.
    const { error: auditError } = await adminClient.from('admin_audit_log').insert({
      actor_id: authData.user.id,
      actor_role: 'admin',
      action: 'direct_email_sent',
      target: to,
      detail: `Subject: ${subject} (from ${sender.from}, Resend ${result.id})`,
    });
    if (auditError) console.error('Audit log write failed', auditError.message);
    return response({ ok: true, id: result.id, accepted: true, from: sender.from });
  } catch {
    return response({ ok: false, error: 'Could not connect to the email provider. Try again.' }, 502);
  }
});
