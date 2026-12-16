# Stage 3 — Integration and end-to-end test matrix

Status: test design started; execution requires an isolated staging project and provider test credentials.

## Test lanes

| Lane | Journey | Required assertions | External dependency |
|---|---|---|---|
| Guest discovery | Search → listing detail → dates | Only approved inventory; consistent total and availability | RayProp/cache |
| Guest booking | Sign in → request → checkout | Server recomputes price; booking belongs to caller | Supabase Auth |
| Payment | Checkout → webhook → confirmation | Signature, amount, currency, reference, idempotency and ledger state agree | Paystack test mode |
| Failed payment | Decline/timeout → retry | Booking remains recoverable; no false confirmation | Paystack test mode |
| Late payment | Expired/cancelled booking → successful charge | Durable unapplied-payment record and operational alert | Paystack test mode |
| Duplicate webhook | Replay same event | Exactly one financial application | Paystack test mode |
| Owner | Submit → review → manage availability | Owner can manage only authorised properties | Supabase |
| Partner | Apply → approve → share → attributed booking | Attribution is locked and commission is not duplicated | Supabase |
| Admin | Verify guest/property → manage issue/payout | Admin-only actions and audit trail | Supabase |
| Notifications | Booking/payment/owner events | Outbox retries and failure visibility | Resend |
| Provider outage | RayProp unavailable/rate-limited | Last good cache retained; no destructive partial sync | RayProp sandbox |

## Execution rules

1. Use synthetic test accounts and isolated property fixtures only.
2. Never use live customer cards, live charges, real payout destinations or real identity documents.
3. Capture request/response correlation IDs and database state transitions, but redact tokens, emails and personal data.
4. Run the full matrix after the payment and migration PRs are deployed to staging.
5. Record each result as PASS, FAIL, BLOCKED or NOT RUN with build SHA and environment.

## Release exit criteria

- No open critical/high failure in guest booking, payment, ledger, owner, partner or admin flows.
- Duplicate and delayed webhooks are safe.
- Provider outages do not delete last-known-good listings.
- Notification failures are retriable and visible.
- All test fixtures are cleaned up or retained only in the isolated test project.
