import { describe, expect, it } from 'vitest';
import {
  computePaystackHmacSha512,
  handlePaystackWebhook,
} from './handler.ts';

const SECRET = 'sk_test_hamlet_webhook_validation';

async function signedRequest(payload: unknown): Promise<Request> {
  const body = JSON.stringify(payload);
  const signature = await computePaystackHmacSha512(body, SECRET);
  return new Request('https://hamlet.test/functions/v1/paystack-webhook', {
    method: 'POST',
    headers: { 'x-paystack-signature': signature },
    body,
  });
}

describe('Paystack webhook payload validation', () => {
  it('rejects amounts that cannot be represented as whole NGN before calling the database', async () => {
    let rpcCalls = 0;
    const req = await signedRequest({
      event: 'charge.success',
      data: {
        status: 'success',
        reference: 'PSK_FRACTIONAL_NGN',
        amount: 10050,
        currency: 'NGN',
        metadata: { booking_id: 'booking-123' },
      },
    });

    const response = await handlePaystackWebhook(req, {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => {
        rpcCalls += 1;
        return { data: null, error: null };
      },
    });

    expect(response.status).toBe(400);
    expect(rpcCalls).toBe(0);
  });

  it('rejects successful charges without a HAMLET booking identifier', async () => {
    let rpcCalls = 0;
    const req = await signedRequest({
      event: 'charge.success',
      data: {
        status: 'success',
        reference: 'PSK_NO_BOOKING_METADATA',
        amount: 10000,
        currency: 'NGN',
        metadata: {},
      },
    });

    const response = await handlePaystackWebhook(req, {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => {
        rpcCalls += 1;
        return { data: null, error: null };
      },
    });

    expect(response.status).toBe(400);
    expect(rpcCalls).toBe(0);
  });

  it('rejects missing or non-NGN currency before calling the database', async () => {
    let rpcCalls = 0;
    const req = await signedRequest({
      event: 'charge.success',
      data: {
        status: 'success',
        reference: 'PSK_MISSING_CURRENCY',
        amount: 10000,
        metadata: { booking_id: 'booking-123' },
      },
    });

    const response = await handlePaystackWebhook(req, {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => {
        rpcCalls += 1;
        return { data: null, error: null };
      },
    });

    expect(response.status).toBe(400);
    expect(rpcCalls).toBe(0);
  });

  it('rejects malformed provider fee values before calling the database', async () => {
    let rpcCalls = 0;
    const req = await signedRequest({
      event: 'charge.success',
      data: {
        status: 'success',
        reference: 'PSK_BAD_FEE',
        amount: 10000,
        fees: -1,
        currency: 'NGN',
        metadata: { booking_id: 'booking-123' },
      },
    });

    const response = await handlePaystackWebhook(req, {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => {
        rpcCalls += 1;
        return { data: null, error: null };
      },
    });

    expect(response.status).toBe(400);
    expect(rpcCalls).toBe(0);
  });
});

describe('Paystack webhook authentication and confirmation flow', () => {
  const okCharge = {
    event: 'charge.success',
    data: {
      status: 'success',
      reference: 'PSK_REF_1',
      amount: 24000000,
      fees: 36000,
      currency: 'NGN',
      metadata: { booking_id: 'booking-123' },
    },
  };

  function makeDeps(overrides: Partial<Parameters<typeof handlePaystackWebhook>[1]> = {}) {
    const calls: unknown[] = [];
    const deps = {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async (params: unknown) => {
        calls.push(params);
        return {
          data: { status: 'confirmed', booking_id: 'booking-123', reference: 'HML-1', variance: 0 } as const,
          error: null,
        };
      },
      ...overrides,
    };
    return { deps, calls };
  }

  it('rejects a request with no signature header before parsing or touching the database', async () => {
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(
      new Request('https://hamlet.test/hook', { method: 'POST', body: JSON.stringify(okCharge) }),
      deps,
    );
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('rejects a signature made with a different secret', async () => {
    const body = JSON.stringify(okCharge);
    const forged = await computePaystackHmacSha512(body, 'sk_test_attacker_secret');
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(
      new Request('https://hamlet.test/hook', {
        method: 'POST',
        headers: { 'x-paystack-signature': forged },
        body,
      }),
      deps,
    );
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('rejects a body that was altered after signing (amount tampering)', async () => {
    const original = JSON.stringify(okCharge);
    const signature = await computePaystackHmacSha512(original, SECRET);
    const tampered = original.replace('24000000', '100');
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(
      new Request('https://hamlet.test/hook', {
        method: 'POST',
        headers: { 'x-paystack-signature': signature },
        body: tampered,
      }),
      deps,
    );
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('fails closed (503) when the secret is missing or still a placeholder', async () => {
    for (const secret of [undefined, '', '  ', 'sk_live_REPLACE_WITH_real_key']) {
      const { deps, calls } = makeDeps({ paystackSecretKey: secret });
      const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
      expect(res.status).toBe(503);
      expect(calls).toHaveLength(0);
    }
  });

  it('only accepts POST', async () => {
    const { deps } = makeDeps();
    const res = await handlePaystackWebhook(new Request('https://hamlet.test/hook', { method: 'GET' }), deps);
    expect(res.status).toBe(405);
  });

  it('acknowledges but ignores signed events other than charge.success', async () => {
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(
      await signedRequest({ event: 'charge.failed', data: { status: 'failed' } }),
      deps,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, ignored: true });
    expect(calls).toHaveLength(0);
  });

  it('fails closed when the reference verifier is not wired', async () => {
    const { deps, calls } = makeDeps();
    const unsafeDeps = {
      ...deps,
      verifyCheckoutReference: undefined,
    } as unknown as Parameters<typeof handlePaystackWebhook>[1];

    const res = await handlePaystackWebhook(await signedRequest(okCharge), unsafeDeps);
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('does not confirm an unbound reference and records the signed charge for reconciliation', async () => {
    const recorded: unknown[] = [];
    const { deps, calls } = makeDeps({
      verifyCheckoutReference: async (bookingId, providerReference) => {
        expect(bookingId).toBe('booking-123');
        expect(providerReference).toBe('PSK_REF_1');
        return false;
      },
      recordUnappliedPaymentRpc: async params => {
        recorded.push(params);
        return {
          data: {
            status: 'flagged_unapplied_payment',
            booking_id: 'booking-123',
            reference: 'HML-1',
            variance: 0,
          },
          error: null,
        };
      },
    });

    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(0);
    expect(recorded).toEqual([{
      target_booking_id: 'booking-123',
      provider_name: 'Paystack',
      provider_ref: 'PSK_REF_1',
      paid_amount_naira: 240000,
      currency_code: 'NGN',
      failure_note: 'Verified Paystack charge did not match a bound checkout reference.',
    }]);
  });

  it('does not confirm or acknowledge an unbound charge when reconciliation recording fails', async () => {
    const { deps, calls } = makeDeps({
      verifyCheckoutReference: async () => false,
      recordUnappliedPaymentRpc: async () => ({ data: null, error: { message: 'ledger unavailable' } }),
    });

    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('does not call confirmation when reference verification throws', async () => {
    const { deps, calls } = makeDeps({
      verifyCheckoutReference: async () => {
        throw new Error('RPC unavailable');
      },
    });

    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('converts kobo to whole naira and forwards the verified reference, fee and booking id', async () => {
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(200);
    expect(calls).toEqual([
      {
        target_booking_id: 'booking-123',
        provider_name: 'Paystack',
        provider_ref: 'PSK_REF_1',
        paid_amount_naira: 240000,
        provider_fee_naira: 360,
        currency_code: 'NGN',
      },
    ]);
  });

  it('falls back to booking_reference metadata when booking_id is absent', async () => {
    const { deps, calls } = makeDeps();
    await handlePaystackWebhook(
      await signedRequest({
        ...okCharge,
        data: { ...okCharge.data, metadata: { booking_reference: 'HML-REF-9' } },
      }),
      deps,
    );
    expect((calls[0] as { target_booking_id: string }).target_booking_id).toBe('HML-REF-9');
  });

  it('hands replays to the database unchanged so idempotency stays server-side', async () => {
    const { deps, calls } = makeDeps();
    const first = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    const second = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
  });

  it('returns a non-2xx status when the database refuses the payment, so Paystack retries and it is not silently lost', async () => {
    const { deps } = makeDeps({
      confirmPaymentRpc: async () => ({ data: null, error: { message: 'Booking payment deadline has already expired.' } }),
    });
    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(422);
  });

  it('returns 500 (retryable) when the database call throws', async () => {
    const { deps } = makeDeps({
      confirmPaymentRpc: async () => {
        throw new Error('connection reset');
      },
    });
    const res = await handlePaystackWebhook(await signedRequest(okCharge), deps);
    expect(res.status).toBe(500);
  });

  it('does not confirm a charge.success event whose transaction status is not success', async () => {
    const { deps, calls } = makeDeps();
    const res = await handlePaystackWebhook(
      await signedRequest({ ...okCharge, data: { ...okCharge.data, status: 'abandoned' } }),
      deps,
    );
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('Paystack webhook: payments the database refuses (audit P-01)', () => {
  const charge = {
    event: 'charge.success',
    data: {
      status: 'success',
      reference: 'PSK_LATE',
      amount: 24000000,
      currency: 'NGN',
      metadata: { booking_id: 'booking-123' },
    },
  };
  const refusal = { data: null, error: { message: 'Booking payment deadline has already expired.', code: 'P0001' } };

  it('records the payment and acknowledges with 200 when the booking can no longer take it', async () => {
    const recorded: unknown[] = [];
    const res = await handlePaystackWebhook(await signedRequest(charge), {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => refusal,
      recordUnappliedPaymentRpc: async params => {
        recorded.push(params);
        return {
          data: { status: 'flagged_unapplied_payment', booking_id: 'booking-123', reference: 'HML-1', variance: 0 },
          error: null,
        };
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, result: { status: 'flagged_unapplied_payment' } });
    expect(recorded).toEqual([
      {
        target_booking_id: 'booking-123',
        provider_name: 'Paystack',
        provider_ref: 'PSK_LATE',
        paid_amount_naira: 240000,
        currency_code: 'NGN',
        failure_note: 'Booking payment deadline has already expired.',
      },
    ]);
  });

  it('does NOT record or swallow transient database errors, so the provider keeps retrying', async () => {
    let recorderCalls = 0;
    for (const error of [
      { message: 'deadlock detected', code: '40P01' },
      { message: 'canceling statement due to statement timeout', code: '57014' },
      { message: 'fetch failed' },
    ]) {
      const res = await handlePaystackWebhook(await signedRequest(charge), {
        paystackSecretKey: SECRET,
        verifyCheckoutReference: async () => true,
        confirmPaymentRpc: async () => ({ data: null, error }),
        recordUnappliedPaymentRpc: async () => {
          recorderCalls += 1;
          return { data: null, error: null };
        },
      });
      expect(res.status).toBe(422);
    }
    expect(recorderCalls).toBe(0);
  });

  it('keeps failing (so the provider retries) if the payment could not be recorded', async () => {
    for (const recorder of [
      async () => ({ data: null, error: { message: 'Booking not found for payment recording.' } }),
      async () => {
        throw new Error('db down');
      },
    ]) {
      const res = await handlePaystackWebhook(await signedRequest(charge), {
        paystackSecretKey: SECRET,
        verifyCheckoutReference: async () => true,
        confirmPaymentRpc: async () => refusal,
        recordUnappliedPaymentRpc: recorder,
      });
      expect(res.status).toBe(422);
    }
  });

  it('behaves as before when no recorder is wired in', async () => {
    const res = await handlePaystackWebhook(await signedRequest(charge), {
      paystackSecretKey: SECRET,
      verifyCheckoutReference: async () => true,
      confirmPaymentRpc: async () => refusal,
    });
    expect(res.status).toBe(422);
  });

  it('never records an unauthenticated request', async () => {
    let recorderCalls = 0;
    const res = await handlePaystackWebhook(
      new Request('https://hamlet.test/hook', {
        method: 'POST',
        headers: { 'x-paystack-signature': 'deadbeef' },
        body: JSON.stringify(charge),
      }),
      {
        paystackSecretKey: SECRET,
        verifyCheckoutReference: async () => true,
        confirmPaymentRpc: async () => refusal,
        recordUnappliedPaymentRpc: async () => {
          recorderCalls += 1;
          return { data: null, error: null };
        },
      },
    );
    expect(res.status).toBe(401);
    expect(recorderCalls).toBe(0);
  });
});
