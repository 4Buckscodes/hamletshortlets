import { describe, expect, it } from 'vitest';
import {
  handlePaystackInitialize,
  type PaystackInitializeDeps,
} from './handler.ts';

const SECRET = 'sk_test_checkout_initialization';
const NOW = new Date('2026-10-23T12:00:00.000Z');

const booking = {
  id: 'booking-123',
  reference: 'HML-CHECKOUT-123',
  guest_id: 'guest-123',
  property_id: 'property-123',
  property_status: 'approved',
  status: 'awaiting_payment',
  guest_total: 240_000,
  refundable_deposit: 0,
  payment_deadline: '2026-10-23T14:00:00.000Z',
  has_confirmed_conflict: false,
  check_in: '2026-10-25',
  guest_account_status: 'active',
  guest_identity_status: 'approved',
} as const;

function checkoutRequest(body: unknown = { booking_id: 'booking-123' }) {
  return new Request('https://hamlet.test/functions/v1/paystack-initialize', {
    method: 'POST',
    headers: {
      authorization: 'Bearer guest-session-token',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function makeDeps(overrides: Partial<PaystackInitializeDeps> = {}) {
  const events: string[] = [];
  const deps: PaystackInitializeDeps = {
    paystackSecretKey: SECRET,
    hamletAppUrl: 'https://hamlet.rest',
    now: () => NOW,
    getAuthenticatedUser: async token => {
      expect(token).toBe('guest-session-token');
      return { id: booking.guest_id, email: 'guest@example.test' };
    },
    loadBookingSnapshot: async () => ({ data: { ...booking }, error: null }),
    initializeTransaction: async params => {
      events.push('paystack-initialized');
      expect(params.amountKobo).toBe(24_000_000);
      expect(params.bookingId).toBe(booking.id);
      expect(params.bookingReference).toBe(booking.reference);
      expect(params.callbackUrl).toContain('https://hamlet.rest/account/bookings?');
      return {
        data: {
          authorization_url: 'https://checkout.paystack.test/authorize',
          access_code: 'access-test',
          reference: 'PSK_CHECKOUT_123',
        },
        error: null,
      };
    },
    bindPaymentReference: async (bookingId, providerReference) => {
      events.push('reference-bound');
      expect(bookingId).toBe(booking.id);
      expect(providerReference).toBe('PSK_CHECKOUT_123');
      return {
        data: {
          ok: true,
          booking_id: booking.id,
          provider_reference: providerReference,
        },
        error: null,
      };
    },
    ...overrides,
  };
  return { deps, events };
}

describe('Paystack checkout initialization reference binding', () => {
  it('binds the provider reference before exposing the authorization URL', async () => {
    const { deps, events } = makeDeps();

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(events).toEqual(['paystack-initialized', 'reference-bound']);
    expect(payload).toMatchObject({
      ok: true,
      authorization_url: 'https://checkout.paystack.test/authorize',
      reference: 'PSK_CHECKOUT_123',
      amount_naira: 240_000,
      settlement_currency: 'NGN',
    });
  });

  it('charges the stay total and the refundable caution deposit in one payment', async () => {
    let chargedKobo = 0;
    const { deps } = makeDeps({
      loadBookingSnapshot: async () => ({ data: { ...booking, refundable_deposit: 100_000 }, error: null }),
      initializeTransaction: async params => {
        chargedKobo = params.amountKobo;
        return {
          data: { authorization_url: 'https://checkout.paystack.test/authorize', access_code: 'a', reference: 'PSK_CHECKOUT_123' },
          error: null,
        };
      },
    });

    const payload = await (await handlePaystackInitialize(checkoutRequest(), deps)).json();

    expect(chargedKobo).toBe(34_000_000);
    expect(payload).toMatchObject({ amount_naira: 340_000, stay_total_naira: 240_000, refundable_deposit_naira: 100_000 });
  });

  it.each([-1, 0.5, Number.NaN, undefined as unknown as number])(
    'refuses checkout when the stored deposit is not a valid amount (%s)',
    async refundable_deposit => {
      const { deps } = makeDeps({
        loadBookingSnapshot: async () => ({ data: { ...booking, refundable_deposit }, error: null }),
      });
      expect((await handlePaystackInitialize(checkoutRequest(), deps)).status).toBe(422);
    },
  );

  it('charges exactly the NGN guest total for a foreign-currency quote, with no FX uplift', async () => {
    // 240,000 NGN at 1,600 NGN/USD displays as $150.00. The charge stays 240,000 NGN.
    let chargedKobo = 0;
    const { deps } = makeDeps({
      loadBookingSnapshot: async () => ({
        data: {
          ...booking,
          quote_currency: 'USD',
          quoted_guest_total: 150,
          exchange_rate_ngn_per_unit: 1600,
          quote_expires_at: '2026-10-23T13:30:00.000Z',
        },
        error: null,
      }),
      initializeTransaction: async params => {
        chargedKobo = params.amountKobo;
        return {
          data: { authorization_url: 'https://checkout.paystack.test/authorize', access_code: 'a', reference: 'PSK_CHECKOUT_123' },
          error: null,
        };
      },
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(chargedKobo).toBe(booking.guest_total * 100);
    expect(payload.amount_naira).toBe(booking.guest_total);
    expect(payload.quoted_guest_total).toBe(150);
    expect(payload).not.toHaveProperty('international_buffer_amount');
  });

  it('does not disclose the checkout URL when the database refuses to bind the reference', async () => {
    let bindingCalls = 0;
    const { deps } = makeDeps({
      bindPaymentReference: async () => {
        bindingCalls += 1;
        return { data: null, error: { message: 'reference conflict' } };
      },
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(bindingCalls).toBe(1);
    expect(payload).toMatchObject({ ok: false, code: 'checkout_reference_binding_failed' });
    expect(payload).not.toHaveProperty('authorization_url');
  });

  it('fails closed when binding returns no affirmative result', async () => {
    const { deps } = makeDeps({
      bindPaymentReference: async () => ({
        data: { ok: false, booking_id: booking.id, provider_reference: 'PSK_CHECKOUT_123' },
        error: null,
      }),
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty('authorization_url');
  });

  it('fails closed if the binding RPC returns a different booking or provider reference', async () => {
    const { deps } = makeDeps({
      bindPaymentReference: async () => ({
        data: { ok: true, booking_id: 'another-booking', provider_reference: 'PSK_CHECKOUT_123' },
        error: null,
      }),
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload).toMatchObject({ ok: false, code: 'checkout_reference_binding_failed' });
    expect(payload).not.toHaveProperty('authorization_url');
  });

  it('does not create a provider transaction when the reference binder is not wired', async () => {
    let gatewayCalls = 0;
    const { deps } = makeDeps({
      bindPaymentReference: undefined as unknown as PaystackInitializeDeps['bindPaymentReference'],
      initializeTransaction: async () => {
        gatewayCalls += 1;
        return {
          data: {
            authorization_url: 'https://checkout.paystack.test/authorize',
            access_code: 'access-test',
            reference: 'PSK_CHECKOUT_123',
          },
          error: null,
        };
      },
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    expect(response.status).toBe(503);
    expect(gatewayCalls).toBe(0);
    expect(await response.json()).not.toHaveProperty('authorization_url');
  });

  it('does not attempt binding when the Paystack initialization fails', async () => {
    let bindingCalls = 0;
    const { deps } = makeDeps({
      initializeTransaction: async () => ({ data: null, error: { message: 'provider unavailable' } }),
      bindPaymentReference: async () => {
        bindingCalls += 1;
        return { data: null, error: null };
      },
    });

    const response = await handlePaystackInitialize(checkoutRequest(), deps);
    expect(response.status).toBe(502);
    expect(bindingCalls).toBe(0);
    expect(await response.json()).not.toHaveProperty('authorization_url');
  });
});
