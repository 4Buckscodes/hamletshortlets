# Payment reconciliation

Compares what Paystack says it collected with what HAMLET's ledger recorded. It is **read-only**: it sends only GET requests to Paystack, writes nothing to the database, and never refunds anything. A person decides what to do with each finding.

## When to run

Daily while payments are live, and always after an incident (webhook or database outage, provider outage, deployment of payment code).

## Steps

1. In the Supabase SQL editor, run `supabase/operations/payment-reconciliation-export.sql`. Save the JSON value of the `ledger` cell (or download the result as JSON) to a file **outside the repository**. Check the file is complete (it must end with `]`).
2. On a trusted machine (Node 22), set `PAYSTACK_SECRET_KEY` in the shell without writing it to a file or shell history, then:

   ```bash
   node scripts/resilience/payment-reconcile.mjs --ledger /path/ledger.json
   ```

   Options: `--from 2026-01-01`, `--to 2026-01-31` (UTC; default is the last 30 days), `--grace-minutes 60`, `--json`, `--provider-file file.json` (offline: `{"transactions": [...], "refunds": [...]}` of raw Paystack objects; you are responsible for it being complete).
3. Read the exit code: **0** clean, **1** findings, **2** could not complete. Exit 2 means nothing was verified; fix the cause and run again.
4. A line starting `NOT YET CHECKED` means some payments were newer than the grace period (measured from the export time). Run again later with a fresh export.

The export holds booking and payment references and amounts. Delete it when you are done.

## Findings

| Finding | Severity | Meaning and what to do |
| --- | --- | --- |
| `paid_missing_from_ledger` | critical | Paystack collected money the ledger does not know. Follow "Recovering a missed payment". |
| `unsupported_currency` | critical / high | A non-NGN charge. Check it in Paystack and decide whether to refund. |
| `amount_mismatch` | high | Ledger and Paystack amounts differ. Check both and the booking total; record the outcome. |
| `reference_on_multiple_bookings` | high | One reference appears on several bookings. Find the true one; flag the others. |
| `multiple_charges_for_booking` | high | Possibly paid twice. Confirm, then decide on a refund. |
| `ledger_charge_not_at_provider` | high | The ledger shows money Paystack did not return. Check the key's account and live/test mode first; then hold payouts and investigate. |
| `refund_not_in_ledger` | high | Money returned at Paystack is not recorded. Record it (admin refund workflow or ledger adjustment) and hold related payouts meanwhile. |
| `unresolved_flagged_payment` | high | A flagged or pending charge (unapplied, under- or overpaid). Decide, then mark it reconciled with a note. Listed until you do. |
| `ledger_charge_without_reference` | medium | Manual charge with no reference. Verify against a statement. |
| `refund_in_progress` | low / medium | Refund not complete at Paystack. Medium means Paystack says it needs attention. |
| `provider_fee_mismatch` | low | Recorded fee differs from Paystack's. Check the settlement statement. |

## Recovering a missed payment

1. Confirm in the Paystack Dashboard that the transaction succeeded and belongs to the booking.
2. Find why the webhook was lost (URL, function health, database) and fix that first.
3. In the Paystack Dashboard, open the webhook event history (under Developers/Webhooks), find the `charge.success` event for the reference and **resend** it. It goes to the currently configured webhook URL and passes through the normal signature check and idempotent database functions. Menu labels may differ.
4. Run this tool again.
   - If the booking was still payable, it is now confirmed.
   - If the payment window had closed (deadline plus grace) or the booking changed, it is **not** confirmed. It is recorded as a flagged unapplied payment, and you must then agree new dates with the guest or refund.
5. If the event cannot be resent, contact Paystack support. Never insert ledger rows or mark a booking paid by hand to stand in for the webhook.

## Limits

- Paystack filters its lists by creation date; the tool reads charges from 7 days before `--from`.
- Refunds are matched to the ledger by booking total, because ledger refund rows carry the bank transfer's reference. A bank-transfer refund and an unrecorded Paystack refund on the same booking could offset each other.
- Disputes and chargebacks, settlements to the bank account, and payouts are not checked.
- A charge entered by hand under a bank reference will show as `ledger_charge_not_at_provider`.
- Paystack request and response shapes were taken from Paystack's public OpenAPI specification (github.com/PaystackOSS/openapi) and have not been run against a live account. Do a first run with a test key.

## Adding a second payment provider

In this tool: write an adapter like `paystackAdapter` in `scripts/resilience/payment-reconcile-logic.mjs` (`name`, `toTransaction`, `toRefund`), and in `scripts/resilience/payment-reconcile.mjs` replace the Paystack fetch functions, the `PAYSTACK_SECRET_KEY` handling and the provider selection. Run it once per provider. The export SQL already carries a `provider` column.

Paystack-coupled places in the application (from a search of the code, tests and UI copy excluded unless they select behaviour):

| Place | Coupling |
| --- | --- |
| `supabase/functions/paystack-initialize/handler.ts` (`defaultInitializePaystackTransaction`, `handlePaystackInitialize`) | Paystack API URL, kobo amount, metadata, response shape |
| `supabase/functions/paystack-initialize/index.ts` | `PAYSTACK_SECRET_KEY`, `bind_paystack_checkout_reference` |
| `supabase/functions/paystack-webhook/handler.ts` | `x-paystack-signature` (HMAC-SHA512), `charge.success`, payload fields, provider name `'Paystack'` |
| `supabase/functions/paystack-webhook/index.ts` | `PAYSTACK_SECRET_KEY`, `verify_paystack_checkout_reference` |
| `supabase/config.toml` | `[functions.paystack-initialize]`, `[functions.paystack-webhook]` |
| `supabase/migrations/20261218110000_paystack_checkout_reference_binding.sql` | `paystack_checkout_references`, bind/verify functions, refuses bookings tied to another provider |
| `app/account/bookings/page.tsx` (`startPaystackCheckout`) | invokes `paystack-initialize` |
| `src/lib/store.tsx` | invokes `paystack-initialize`; `VERIFY_PAYMENT` uses provider `'Paystack'` |
| `src/components/booking/BookingCard.tsx` | "Paystack" checkout wording |
| `src/legacy-pages/admin/Ledger.tsx`, `src/legacy-pages/admin/Overview.tsx`, `src/legacy-pages/admin/Bookings.tsx` | "Paystack" labels on fees and confirmation |
| `supabase/functions/booking-notifications/templates.ts` | "Paystack" wording in guest email |
| `.env.example` | `PAYSTACK_SECRET_KEY` |

Guest-facing pages under `app/` and `src/legacy-pages/` also name Paystack. Search with `grep -rniI paystack app src supabase`. The database functions `confirm_booking_payment_webhook` and `record_unapplied_provider_payment` take the provider name as a parameter and do not need to change for it; they accept NGN only.
