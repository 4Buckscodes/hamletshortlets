# RayProp API contract request for HAMLET

**Purpose:** Obtain the authoritative, current request and response contracts required to implement and test RayProp booking operations safely.

**Environment requested:** RayProp sandbox only. HAMLET will not create live holds, reservations, cancellations or wallet debits during contract discovery.

## 1. API version and authentication

Please confirm:

- The supported API base URL and API version for our account.
- Whether all endpoints use `x-api-key` and whether sandbox and live keys use the same endpoint paths.
- Whether any endpoint requires additional headers, account identifiers, idempotency keys or content types.
- Whether the developer portal examples are complete and current.

## 2. Availability

Our current implementation calls:

- Method: `GET`
- Path: `/availability`
- Query: `listing_id`, `check_in`, `check_out`

The provider currently responds with HTTP 400, `Missing required parameters`, despite those query parameters being present.

Please provide:

- Exact method, path and parameter names, including case and location (query, path or JSON body).
- One complete valid sandbox request.
- A complete success response for available dates and unavailable dates.
- Required date format and timezone rules.
- Error response schema and meanings for missing, invalid or unsupported parameters.
- Whether guest count is required for availability.

Please explain why the request above returns `Missing required parameters`, or provide a known-good request we can reproduce.

## 3. Quote

Please provide:

- Exact method and path.
- Full required and optional JSON request schema, including listing ID, dates, guest count and markup fields.
- Complete success and error response examples.
- Quote ID field and its scope.
- Quote expiry field and exact expiry semantics.
- Itemised amount fields, currency, integer units and rounding rules.
- VAT/tax treatment and whether the quote total already includes it.
- Exact meaning and unit of `developer_markup_per_night`.
- Whether quote creation has side effects or charges the wallet.

## 4. Hold

Please provide:

- Exact method and path.
- Full request and response schemas.
- Whether a quote ID is mandatory and whether the hold must match the quoted dates, guests and amount.
- Hold ID field, duration and expiry timestamp semantics.
- Whether creating a hold blocks inventory immediately.
- Duplicate/idempotency behaviour.
- Conflict response for dates already held or booked.
- Exact release/cancel-hold endpoint and request body.
- What happens automatically at expiry, including the same-key cooldown described in the portal.

## 5. Reservation

Please provide:

- Exact method and path.
- Full request and response schemas.
- Required quote ID, hold ID, guest details and any guest payment evidence.
- Whether reservation creation immediately debits the RayProp wallet.
- Whether a reservation is confirmed synchronously or requires a later status/webhook event.
- Reservation ID and status fields.
- Idempotency requirements and duplicate-request behaviour.
- Error cases, especially insufficient wallet balance, expired hold, changed price and provider timeout.
- Whether a timed-out request can have succeeded upstream and how HAMLET should safely reconcile it.

## 6. Cancellation and refunds

Please provide:

- Exact reservation cancellation method, path, request and response schemas.
- Cancellation eligibility and deadlines.
- Cancellation fees and refund calculation rules.
- Whether cancellation refunds the prefunded wallet automatically, partially or not at all.
- Refund processing time and final status fields.
- Whether cancellation is synchronous or confirmed through a webhook.
- How to query a reservation after a timeout or uncertain cancellation result.

Please distinguish cancellation of a temporary hold from cancellation of a confirmed reservation.

## 7. Webhooks and reconciliation

Please provide:

- All event names and their payload schemas.
- Signature header, signing algorithm, canonical signed content and verification example.
- Timestamp/replay protection requirements.
- Retry schedule and expected acknowledgement response.
- Event ID or unique delivery ID for deduplication.
- Ordering guarantees, if any.
- Reservation status lookup endpoint for reconciliation after missed or delayed events.

## 8. Sandbox and account readiness

Please confirm:

- Sandbox supports the complete availability → quote → hold → reservation → cancellation lifecycle.
- Sandbox holds and reservations do not debit real funds.
- Test listing IDs and date ranges that can reliably exercise available, unavailable, conflict and expiry cases.
- Whether sandbox webhooks can be triggered or replayed.
- Whether the HAMLET account has the required booking permissions.
- Any wallet or account configuration needed before sandbox booking tests.

Do not send live API keys or wallet credentials by email. We only need endpoint contracts, test identifiers and account capability confirmation.

## 9. Financial sequence recommendation

HAMLET collects guest payments through Paystack, while the RayProp reservation flow is documented as debiting a prefunded RayProp wallet. Please recommend and document the supported order of operations:

1. Quote and hold, then collect guest payment, then confirm provider reservation; or
2. Quote and hold, confirm provider reservation, then collect guest payment.

For each sequence, explain the supported recovery path when the second payment leg fails. In particular, confirm whether a failed Paystack payment can safely release a hold, and whether a provider reservation can be reversed/refunded if the guest payment fails.

## 10. Requested deliverable

A current OpenAPI file, Postman collection or equivalent machine-readable specification would be ideal. If unavailable, please provide complete copy-and-paste sandbox examples for each endpoint, including headers, request bodies, success responses and error responses.

HAMLET will use the confirmed sandbox contract to implement a server-side adapter and automated tests. We will not infer undocumented request fields or test booking mutations against the live environment.
