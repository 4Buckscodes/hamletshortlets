# HAMLET Operations Runbook — Booking, Payments, Deposits & Payouts

This runbook describes the current application and database workflows. It is an operator checklist, not a statement that production credentials, bank transfers, or live Supabase migrations have been activated.

## 1. Listing and partner readiness

1. Partner submits a property through the partner workspace. New submissions remain under review.
2. Admin reviews ownership, identity, authority to list, and physical inspection independently.
3. Approve only when all four verification outcomes are `verified`. The database review RPC enforces this.
4. If information is incomplete, return the property for correction with a clear reviewer note. Rejected properties require a fresh submission.
5. Confirm the property is approved before accepting guest bookings.

## 2. Booking and payment

1. Guest submits a booking request. The database booking trigger validates the guest, property, dates, capacity, availability, agent/referrer attribution and authoritative price snapshot.
2. The booking remains a request until the owner/operations workflow advances it to `awaiting_payment`.
3. The guest pays using the payment provider checkout. The browser return page is not proof of payment.
4. Paystack's signed webhook is the payment-confirmation authority. The database confirms the stored booking amount and writes the payment ledger idempotently.
5. Underpayments are left unconfirmed and recorded as flagged ledger exceptions. Operations investigates the variance; do not manually mark the booking paid from a screenshot or browser redirect.
6. Duplicate webhook delivery should not create duplicate ledger entries.

## 3. Payment ledger reconciliation

Use **Admin → Settlements**.

1. Search by booking reference, provider reference, description or note.
2. Review the record type, original amount, provider reference, variance and operator note.
3. Use **Reconcile record** to mark a ledger record recorded, pending, flagged or reconciled. Add an explanation or bank/provider statement reference.
4. Reconciliation changes the record's operational status and note only. It does not alter the original amount or beneficiary payout status.
5. Use **Payout status** only for eligible payable rows. Do not use it to reconcile guest charges, provider fees or refunds.
6. A payout may be approved or marked paid only after the booking stay is completed and the beneficiary has passed the required payout identity verification.
7. The paid status is an administrative record of an external transfer; the app does not execute the bank transfer in this workflow.

## 4. Caution deposit inspection and evidence

1. Caution deposits are tracked separately from accommodation revenue, guest service fees, mandatory charges, agent/referral commissions and HAMLET allocation.
2. After checkout, the authorised property manager records an inspection note and may flag a dispute.
3. Upload evidence through the caution-deposit drawer. Allowed files: JPG, PNG, WEBP and PDF; maximum 8 MB per file and 10 files per booking.
4. Evidence is stored in the private `caution-evidence` bucket under a booking-specific path. Booking parties and authorised operators can read it; guests cannot upload or modify it.
5. Existing evidence is append-only. Do not remove or replace prior evidence. Keep notes factual and include the inspection date/context.
6. A partner can submit inspection information or flag a dispute. Final refund/deduction decisions are reserved for HAMLET administrators.

## 5. Caution refund or deduction

1. Record the inspection outcome and any dispute before making a final decision.
2. A full refund must return the entire deposit, have no deduction, and include the completed bank/payment reference.
3. A partial refund must account for the entire deposit as a documented deduction plus the actual refund transfer. A deduction requires a reason and supporting evidence.
4. Do not mark a refund as completed while the bank/provider transfer is still pending.
5. The database records separate `caution_deduction` and `caution_refund` ledger rows. These remain distinct from accommodation refunds and platform income.

## 6. Booking cancellation and guest refund

1. The current refund workflow accepts bookings in `cancelled`, `disputed` or `no_show` states.
2. Complete the external Paystack/bank refund first and retain the provider/bank reference.
3. Record the refund through the admin booking workflow with the exact amount, completed transfer reference and an explanatory note.
4. The database refuses to mark a refund processed without that reference. Replaying the same reference and amount is idempotent.
5. The refund operation reverses eligible unpaid commissions/referral rewards. A caution deposit remains a separate liability and must be handled through its own inspection/refund workflow.

## 7. Partner and owner settlements

1. Review booking completion and the booking's immutable pricing/commercial snapshot.
2. Check owner accommodation proceeds, mandatory charges, standard closing-agent commission, any accepted owner-agent deal commission, direct-referrer reward, provider charge, reserve and HAMLET allocation as separate ledger concepts.
3. Do not pay a partner before the stay is completed and payout identity verification is confirmed.
4. Do not reverse a payout already marked paid through the normal status RPC. Use a separately audited recovery adjustment.
5. Confirm the actual bank batch/reference outside HAMLET before recording a payout as paid.

## 8. Booking issues and guest arrival

General messages sent through Horatio wait in **Admin → Boardroom**, once that release is approved and live. See [the Muse team guide](muse-team/README.md).

1. Guest support issues are reported against a booking and follow the issue assignment, investigation, escalation and closure workflow.
2. Keep updates factual and linked to the booking; document the resolution before closure.
3. Guest arrival instructions are read from the booking Wayfinder. Sensitive access codes are displayed only when the database says the booking is inside the permitted unlock window.

## 9. Release gates that still require business/finance decisions

The code does not determine these commercial policies. HAMLET must approve them before live operations:
- Who holds caution deposits and the exact custody arrangement.
- Inspection window and refund SLA after checkout.
- Cancellation, no-show, early-checkout, damage and dispute policy.
- Owner and partner payout schedule, minimums and reserve/holdback.
- Tax and statutory treatment of platform fees, mandatory charges and partner earnings.
- Production Paystack/Resend credentials, webhook endpoint verification and actual transfer procedures.

## 10. Operator rules

- Never treat a browser return, screenshot or guest message as payment confirmation.
- Never combine a refundable caution deposit with platform revenue or accommodation proceeds.
- Never mark a bank/provider transfer as completed before it has actually happened.
- Never edit historical booking price or commercial snapshots to repair a later issue; use an audited adjustment.
- Use the audit trail and preserve provider references, evidence and explanations for every financial decision.
