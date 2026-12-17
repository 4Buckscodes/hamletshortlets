# RayProp live booking integration readiness

**Status:** Investigation and design only. No production deployment is authorised by this document.
**Reviewed:** 17 December 2026
**Repository:** `4Buckscodes/hamletshortlets`
**Provider base URL shown in the current RayProp developer portal:** `https://api.rayprop.io/functions/v1/complete-api`

## 1. Current verified position

- HAMLET's scheduled RayProp sync completed successfully against the configured live credential: 19 pages and 910 Lagos listings in the latest observed run.
- `rayprop-public-listings` returned HTTP 200 from HAMLET's cached `provider_listings` copy.
- `rayprop-availability` returned an upstream HTTP 400, with the provider message `Missing required parameters`, for a request containing `listing_id`, `check_in`, and `check_out`.
- The current public RayProp developer portal documents `GET /availability?listing_id=...&check_in=...&check_out=...`. This does not explain the observed 400. Do not silently switch to the older support article's `POST /availability/check` contract; that article documents a different legacy base URL and authentication style.
- The current `external-booking-request` function creates a HAMLET booking-request record after a provider availability check. It does not create a RayProp quote, hold, or reservation.
- The external booking request function now prefers `RAYPROP_API_KEY` and retains `RAYPROP_SANDBOX_API_KEY` as fallback (merged separately in PR #253). The deployment of that small credential fix was verified as Edge Function version 4.
- The native HAMLET property booking flow and Paystack flow are separate from RayProp provider inventory. Do not route provider inventory through the native property payment lifecycle without an explicit integration design.

## 2. Current provider contract (developer portal)

The current portal describes this sequence:

1. `GET /listings` — search supply.
2. `GET /availability` — check the requested dates.
3. `POST /quotes` — price the stay, including provider tax and optional `developer_markup_per_night`; quotes are valid for 30 minutes.
4. `POST /holds` — temporarily block the dates; live holds last 15 minutes.
5. `POST /reservations` — confirm and settle against HAMLET's prefunded RayProp wallet.

Additional contract points shown by the portal:

- Authentication: `x-api-key`.
- Amounts: integer NGN kobo.
- Listing IDs: opaque public IDs such as `11F350DA`; use the provider ID, not HAMLET's internal UUID.
- Search payloads withhold exact address and host contact details.
- Address/host details are released only after payment is verified.
- Minimum stay and advance-notice constraints are enforced at quote/hold time.
- A hold expiry can trigger a 30-minute same-key re-hold cooldown.
- Reservation confirmation debits the provider wallet under a row-level lock.
- The provider's stated booking lifecycle is `reservation.created → reservation.booked → reservation.checked_in → reservation.completed`.

These details are taken from the current RayProp developer portal and must be reconfirmed with the provider before production implementation.

## 3. HAMLET pricing integration rule

HAMLET's existing provider listing UI converts RayProp's `price_per_night` from kobo to naira and applies its domestic guest-facing markup for display. The current RayProp developer portal also describes passing `developer_markup_per_night` into the quote request so the markup is incorporated into the provider quote.

Before implementation, choose one authoritative method:

- Preferred candidate: pass HAMLET's approved markup to RayProp's quote endpoint and use the returned quote totals as the checkout snapshot.
- Do not also add the same markup in HAMLET's quote calculation. That would double-charge the guest.
- Persist the provider quote ID, itemised quote totals, currency, date range, markup amount and quote expiry against the external booking request.
- Keep all amounts as integer kobo internally at provider/payment boundaries. Convert to naira only for display and only at the UI boundary.
- Reconcile VAT, RayProp supply cost, HAMLET markup, Paystack fee and any separately refundable deposit as distinct ledger components. Do not assume the provider's 7.5% VAT or its all-in listing price is interchangeable with HAMLET's native-property pricing rules.

The exact markup amount and rounding method must be approved against HAMLET's current central pricing module before the quote adapter is built.

## 4. Booking and payment sequencing: decision required

RayProp documents a 15-minute live hold and a wallet-debited reservation. HAMLET's existing first-party partner flow has a two-hour payment window. Those timings and money movements cannot simply be combined.

The implementation must answer these questions before code is allowed to create holds or reservations:

1. Does RayProp's `POST /reservations` immediately debit the prefunded wallet and confirm the reservation, or is there a separate payment/confirmation step?
2. Does a reservation require an active hold ID and quote ID? What exact fields are required in each POST body?
3. Is there an endpoint to release/cancel a hold, and what happens to the hold after a failed guest payment?
4. If HAMLET successfully charges the guest through Paystack but RayProp rejects the reservation, what is the supported refund/reversal process and timing?
5. If HAMLET creates the RayProp reservation before charging the guest, what is the cancellation/refund policy if Paystack payment fails?
6. Are sandbox quotes, holds, reservations, webhooks and wallet balances fully simulated without real funds?
7. What are the idempotency header/body rules for quote, hold and reservation calls?
8. Which webhook events and signature-verification scheme should HAMLET implement?
9. Does the live account have booking permission and a funded wallet, and what is the current wallet balance/booking cap? Do not query or expose secret values.

No ordering of guest charge and provider wallet debit should be implemented until RayProp confirms the safe transactional sequence. The desired result is one auditable HAMLET booking record with idempotent provider and payment references, not two unrelated transactions.

## 5. Proposed architecture after provider confirmation

Keep the RayProp integration server-side in Supabase Edge Functions. Never send the RayProp key to the browser.

Suggested responsibilities:

- `rayprop-availability`: provider availability lookup only; normalise provider response and stable errors.
- `rayprop-quote`: validate listing/date/guest input, call provider quote, return a safe price summary and persist quote snapshot.
- `rayprop-hold`: create an idempotent temporary hold only after quote validation and explicit guest intent.
- `rayprop-reservation`: finalise a valid hold according to the provider-confirmed payment sequence; persist provider reservation ID and status.
- `rayprop-webhook`: verify provider signatures, process reservation lifecycle events idempotently, and update the matching HAMLET booking.
- `external-booking-request`: remain the guest-facing request entry point, but evolve into a stateful workflow only after quote/hold/settlement responsibilities are defined.

Use a provider adapter with explicit typed request/response schemas and tests for success, malformed responses, timeouts, 400 validation errors, 401/403, 409 availability/hold conflicts, 429 and 5xx. Never interpret an unknown provider response as available.

Persist a state machine with distinct states such as `requested`, `quoted`, `held`, `guest_payment_pending`, `provider_reservation_pending`, `confirmed`, `payment_failed`, `provider_failed`, `refund_pending`, `cancelled`, and `expired`. Exact states should be mapped to the existing HAMLET external booking schema rather than introduced as unchecked free text.

## 6. Security, reliability and operational requirements

- Do not log API keys, full guest PII, or raw provider payloads that may contain private fields.
- Treat provider data as untrusted input; project only approved public listing fields.
- Add a shared, database-backed provider request budget. Current in-memory rate limits are per Edge Function instance and are not a global cap.
- Use request idempotency keys for quote/hold/reservation operations wherever the provider supports them.
- Store provider IDs and raw status codes in restricted server-side tables; expose only safe, user-facing status.
- Handle webhook retries and out-of-order events. A duplicate event must never create a second reservation, payment, ledger allocation or refund.
- Do not mark a stay confirmed from a browser redirect or Paystack callback page. Confirmation must come from verified server-side provider/payment evidence.
- Keep RayProp's wallet debit and Paystack guest payment separately reconcilable. They are different financial events.
- Do not expose exact address or host contact data before the provider says payment is verified.
- Add staging integration tests before any production deploy. Never use a live key to test a hold or reservation.

## 7. Pre-implementation test matrix

| Area | Required tests |
| --- | --- |
| Availability | Correct dates, reversed dates, invalid dates, past dates, minimum stay, no availability, unknown provider status |
| Quote | Exact kobo arithmetic, markup once only, VAT, quote expiry, stale quote, changed dates |
| Hold | Successful hold, duplicate request, hold conflict, expiry, cooldown, release after failed payment |
| Guest payment | Paystack success, decline, abandoned checkout, duplicate webhook, invalid signature, wrong amount |
| Provider reservation | Success, wallet insufficient, expired hold, provider timeout, duplicate request, delayed webhook |
| Reconciliation | Guest paid/provider failed, provider reserved/guest payment failed, refund pending, duplicate settlement |
| Privacy | No host PII in listing/search/availability/quote response; exact address only after verified payment |
| Abuse/cost | Global rate cap, repeated unique listing checks, provider 429 and 5xx degradation |

## 8. Explicit release gates

This work is not production-ready until all are true:

- RayProp confirms the live availability contract and explains the reproduced 400.
- RayProp supplies complete request/response schemas for quotes, holds, reservations, cancellation/release and webhooks.
- RayProp confirms the wallet debit, refund and settlement semantics in writing.
- HAMLET approves the guest-charge/provider-debit ordering and financial reconciliation model.
- A separate staging Supabase project and RayProp sandbox key complete the full booking lifecycle without real funds.
- Automated tests cover idempotency, payment/provider failure combinations and webhook security.
- The owner explicitly authorises a reviewed deployment plan.

**No production deployment, live hold, live reservation or real charge is authorised by this plan.**
