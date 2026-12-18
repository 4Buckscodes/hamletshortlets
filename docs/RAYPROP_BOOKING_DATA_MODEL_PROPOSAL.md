# HAMLET provider booking data model proposal

**Status:** Design proposal only. Not a migration. Do not apply to production until RayProp's contract and the payment sequence are confirmed.

## Why an additive model is needed

The current `external_booking_requests` table supports the initial guest request queue. Its status constraint is limited to:

- `requested`
- `checking`
- `declined`
- `cancelled`

The related `external_booking_request_sources` table stores the provider and provider listing ID in a service-role-only table. This separation should be preserved.

The existing request status should not be overloaded with quote, hold, reservation and payment states. Those are separate lifecycle facts and have different retry and reconciliation rules.

## Proposed additive structure

Use a separate server-only provider booking operations table linked one-to-one or one-to-many with the existing request, depending on whether HAMLET permits a guest to re-quote the same request.

Candidate fields, subject to the confirmed provider contract:

| Field | Purpose |
| --- | --- |
| `id` | Internal operation UUID |
| `request_id` | Foreign key to the existing external booking request |
| `provider` | Provider identifier, initially RayProp |
| `provider_listing_id` | Opaque provider listing ID |
| `provider_quote_id` | Provider quote reference |
| `provider_hold_id` | Provider hold reference |
| `provider_reservation_id` | Provider reservation reference |
| `provider_status` | Provider's exact status, stored separately from HAMLET status |
| `hamlet_booking_state` | Constrained internal lifecycle state |
| `quote_expires_at` | Quote expiry timestamp |
| `hold_expires_at` | Hold expiry timestamp |
| `currency` | Expected NGN, validated from provider response |
| `amounts_kobo` | Integer itemised quote snapshot, after exact schema is confirmed |
| `markup_kobo` | HAMLET markup snapshot, applied exactly once |
| `paystack_reference` | Guest payment reference, nullable until payment initiated |
| `provider_idempotency_key` | Stable key for provider mutation retry |
| `last_provider_event_id` | Last processed webhook event identifier |
| `created_at`, `updated_at` | Audit timestamps |

Do not store the RayProp API key, full card/payment credentials, or unnecessary guest identity fields in this table. Guest identity remains on the existing request/payment records.

## Candidate HAMLET lifecycle

The following states are a proposal, not a confirmed provider contract:

1. `requested`
2. `quoted`
3. `held`
4. `guest_payment_pending`
5. `provider_reservation_pending`
6. `confirmed`
7. `payment_failed`
8. `provider_failed`
9. `refund_pending`
10. `cancelled`
11. `expired`

Keep the provider's raw status in a separate field. Map only documented provider states to HAMLET states. Unknown provider statuses must enter a reconciliation/error path, never silently become `confirmed`.

## Invariants and database safeguards

- Provider mutation calls must be initiated server-side only.
- Unique constraints should prevent duplicate provider reservation IDs and duplicate processed webhook event IDs.
- Idempotency keys must be stable across retries of the same logical operation.
- A booking must never be marked `confirmed` from a browser redirect or client-supplied status.
- Quote, hold and reservation references must be scoped to the same request, listing and stay dates.
- Amounts remain integer kobo. Store a quote snapshot so later listing price changes cannot alter an already presented quote.
- Persist the provider's quote expiry and hold expiry; do not rely only on client timers.
- Record state transitions in an append-only event/audit table, including actor, operation, timestamp, outcome and safe error code.
- Do not persist full raw provider payloads unless a documented field allowlist and retention policy exist.
- Webhook processing must be idempotent and tolerate duplicate and out-of-order delivery.
- Cancellation of a hold and cancellation of a confirmed reservation must be separate operations.

## Payment orchestration decision still required

The schema must not encode an assumed order between Paystack guest collection and RayProp wallet debit. RayProp must first confirm reservation debit timing, hold release, cancellation/refund semantics and sandbox behaviour. HAMLET must then approve the sequence and failure compensation rules.

At minimum, reconciliation must be able to represent:

- Guest payment succeeded, provider reservation failed.
- Provider reservation succeeded, guest payment failed.
- Guest payment pending while provider hold expires.
- Provider webhook delayed or duplicated.
- Cancellation requested but provider outcome is unknown.
- Refund initiated but not yet completed.

## Implementation gate

Do not create or apply a database migration until:

1. RayProp supplies exact quote, hold, reservation, cancellation and webhook schemas.
2. Availability's current 400 response is explained and reproduced with a known-good sandbox request.
3. The Paystack/RayProp settlement order is approved.
4. The proposed states and amount snapshot are reviewed against HAMLET's existing payment and booking tables.
5. Automated migration and state-transition tests are written.
