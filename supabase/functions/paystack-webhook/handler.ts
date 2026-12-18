export interface ConfirmWebhookParams {
  target_booking_id: string;
  provider_name: string;
  provider_ref: string;
  paid_amount_naira: number;
  provider_fee_naira: number;
  currency_code: string;
}

export interface ConfirmWebhookResult {
  status: 'confirmed' | 'already_confirmed' | 'flagged_underpayment' | 'flagged_unapplied_payment';
  booking_id: string;
  reference: string;
  variance: number;
}

export interface RecordUnappliedPaymentParams {
  target_booking_id: string;
  provider_name: string;
  provider_ref: string;
  paid_amount_naira: number;
  currency_code: string;
  failure_note: string;
}

export interface PaystackWebhookDeps {
  paystackSecretKey: string | undefined;
  /** Must be wired to the service-role verification RPC; a missing verifier fails closed. */
  verifyCheckoutReference: (bookingId: string, providerReference: string) => Promise<boolean>;
  confirmPaymentRpc: (params: ConfirmWebhookParams) => Promise<{
    data: ConfirmWebhookResult | null;
    /** `code` is the Postgres SQLSTATE; P0001 marks a business-rule refusal (not a transient fault). */
    error: { message: string; code?: string } | null;
  }>;
  /**
   * Records a verified payment that the database refused to apply (late, cancelled, already paid...)
   * so the money is never invisible. Optional: without it the old retry-only behaviour remains.
   */
  recordUnappliedPaymentRpc?: (params: RecordUnappliedPaymentParams) => Promise<{
    data: ConfirmWebhookResult | null;
    error: { message: string } | null;
  }>;
}

interface PaystackWebhookPayload {
  event?: unknown;
  data?: {
    status?: unknown;
    reference?: unknown;
    amount?: unknown;
    fees?: unknown;
    currency?: unknown;
    metadata?: {
      booking_id?: unknown;
      booking_reference?: unknown;
    } | null;
  } | null;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const cleanReceived = receivedHex.trim().toLowerCase();
  if (expectedHex.length !== cleanReceived.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHex.length; i += 1) {
    diff |= expectedHex.charCodeAt(i) ^ cleanReceived.charCodeAt(i);
  }
  return diff === 0;
}

export async function computePaystackHmacSha512(
  rawBody: string,
  secretKey: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(rawBody));
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretKey: string,
): Promise<boolean> {
  if (!signatureHeader || !secretKey) return false;
  const expected = await computePaystackHmacSha512(rawBody, secretKey);
  return timingSafeHexEqual(expected, signatureHeader);
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export async function handlePaystackWebhook(
  req: Request,
  deps: PaystackWebhookDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type, x-paystack-signature',
      },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  const secret = deps.paystackSecretKey?.trim();
  if (!secret || secret.toLowerCase().includes('replace_with_')) {
    return jsonResponse(
      { ok: false, error: 'Payment webhook secret is not configured on the server.' },
      503,
    );
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature');
  const signatureValid = await verifyPaystackSignature(rawBody, signature, secret);
  if (!signatureValid) {
    return jsonResponse({ ok: false, error: 'Invalid Paystack webhook signature.' }, 401);
  }

  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: 'Malformed JSON webhook body.' }, 400);
  }

  if (!parsedPayload || typeof parsedPayload !== 'object' || Array.isArray(parsedPayload)) {
    return jsonResponse({ ok: false, error: 'Webhook JSON payload must be an object.' }, 400);
  }

  const payload = parsedPayload as PaystackWebhookPayload;
  const eventName = typeof payload.event === 'string' ? payload.event : '';
  if (eventName !== 'charge.success') {
    return jsonResponse({ ok: true, ignored: true, event: eventName }, 200);
  }

  const data = payload.data;
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.status !== 'success') {
    return jsonResponse({ ok: false, error: 'Charge payload is missing success status.' }, 400);
  }

  const providerRef = typeof data.reference === 'string' ? data.reference.trim() : '';
  if (!providerRef) {
    return jsonResponse({ ok: false, error: 'Provider transaction reference is missing.' }, 400);
  }

  const amountKobo = typeof data.amount === 'number' ? data.amount : Number.NaN;
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0 || amountKobo % 100 !== 0) {
    return jsonResponse({ ok: false, error: 'Invalid transaction amount in kobo; NGN payments must resolve to whole Naira.' }, 400);
  }

  if (data.fees !== undefined && data.fees !== null &&
    (typeof data.fees !== 'number' || !Number.isSafeInteger(data.fees) || data.fees < 0)) {
    return jsonResponse({ ok: false, error: 'Invalid Paystack provider fee in kobo.' }, 400);
  }

  const metadataBookingId =
    typeof data.metadata?.booking_id === 'string' && data.metadata.booking_id.trim()
      ? data.metadata.booking_id.trim()
      : typeof data.metadata?.booking_reference === 'string' && data.metadata.booking_reference.trim()
        ? data.metadata.booking_reference.trim()
        : ''; 
  if (!metadataBookingId) {
    return jsonResponse({ ok: false, error: 'Booking metadata is missing from the Paystack transaction.' }, 400);
  }

  const paidAmountNaira = Math.floor(amountKobo / 100);
  const providerFeeNaira =
    typeof data.fees === 'number' && Number.isFinite(data.fees) && data.fees > 0
      ? Math.round(data.fees / 100)
      : 0;
  const currencyCode = typeof data.currency === 'string' ? data.currency.trim().toUpperCase() : '';
  if (currencyCode !== 'NGN') {
    return jsonResponse({ ok: false, error: 'Unsupported or missing Paystack payment currency. HAMLET currently accepts NGN settlement only.' }, 400);
  }

  if (typeof deps.verifyCheckoutReference !== 'function') {
    return jsonResponse({ ok: false, error: 'Payment reference verification is not configured.' }, 503);
  }

  try {
    const referenceIsBound = await deps.verifyCheckoutReference(metadataBookingId, providerRef);
    if (!referenceIsBound) {
      // A verified charge with an unexpected reference is real money, but it must never confirm
      // this booking. Record it for reconciliation if possible; otherwise keep the webhook retryable.
      if (deps.recordUnappliedPaymentRpc) {
        const recorded = await deps.recordUnappliedPaymentRpc({
          target_booking_id: metadataBookingId,
          provider_name: 'Paystack',
          provider_ref: providerRef,
          paid_amount_naira: paidAmountNaira,
          currency_code: currencyCode,
          failure_note: 'Verified Paystack charge did not match a bound checkout reference.',
        });
        if (!recorded.error && recorded.data) {
          return jsonResponse({ ok: true, result: recorded.data }, 200);
        }
      }

      return jsonResponse({ ok: false, error: 'Paystack reference could not be matched or recorded for reconciliation.' }, 503);
    }
  } catch {
    // Never fall through to confirmation if reference verification is unavailable or throws.
    return jsonResponse({ ok: false, error: 'Could not verify the Paystack checkout reference.' }, 503);
  }

  let rpcResult: ConfirmWebhookResult | null = null;
  let error: { message: string; code?: string } | null = null;
  try {
    const rpcOutcome = await deps.confirmPaymentRpc({
      target_booking_id: metadataBookingId,
      provider_name: 'Paystack',
      provider_ref: providerRef,
      paid_amount_naira: paidAmountNaira,
      provider_fee_naira: providerFeeNaira,
      currency_code: currencyCode,
    });
    rpcResult = rpcOutcome.data;
    error = rpcOutcome.error;
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Payment confirmation RPC failed.' },
      500,
    );
  }

  if (error && error.code === 'P0001' && deps.recordUnappliedPaymentRpc) {
    // The payment is genuine (signature verified) but the booking cannot take it any more.
    // Keep an auditable record, then acknowledge so the provider stops retrying.
    try {
      const recorded = await deps.recordUnappliedPaymentRpc({
        target_booking_id: metadataBookingId,
        provider_name: 'Paystack',
        provider_ref: providerRef,
        paid_amount_naira: paidAmountNaira,
        currency_code: currencyCode,
        failure_note: error.message,
      });
      if (!recorded.error && recorded.data) {
        return jsonResponse({ ok: true, result: recorded.data }, 200);
      }
    } catch {
      // fall through: an unrecorded payment must keep failing so the provider retries
    }
  }

  if (error || !rpcResult) {
    return jsonResponse(
      { ok: false, error: error?.message ?? 'Booking payment confirmation failed.' },
      422,
    );
  }

  return jsonResponse({ ok: true, result: rpcResult }, 200);
}
