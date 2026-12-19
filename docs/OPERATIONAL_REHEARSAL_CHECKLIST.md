# HAMLET Operational Rehearsal Checklist

Related: #166  
Status: Test plan only — no production deployment, production migration, real charge, refund or payout is authorised.

## 1. Preconditions

- [ ] Run only against an isolated non-production Supabase project and matching preview deployment.
- [ ] Record the exact Git commit SHA, environment URL, migration state and test-run IDs.
- [ ] Use synthetic guest, owner, agent, manager and admin accounts with distinct roles.
- [ ] Confirm test Paystack keys/webhook configuration are isolated from production.
- [ ] Confirm Resend test sender/configuration cannot send misleading live transactional messages.
- [ ] Seed only synthetic properties, availability, bookings, deposits and payout beneficiaries.
- [ ] Confirm the current `docs/PRICING_AND_PAYMENT_CONTRACT.md` is the pricing authority.

## 2. Pricing oracle

Use owner accommodation base **B = ₦200,000** for a seven-night example. Expected domestic guest accommodation price is **₦240,000** (B + 20% guest service fee), before separately disclosed mandatory charges and refundable caution deposit.

With eligible direct referrer, expected 20% pool allocations are:
- Closing agent: ₦20,000 (10% of B)
- Direct referrer: ₦5,000 (2.5% of B)
- HAMLET: ₦10,000 (5% of B)
- Settlement reserve: ₦5,000 (2.5% of B)

Without eligible direct referrer:
- Closing agent: ₦20,000
- Direct referrer: ₦0
- HAMLET: ₦15,000
- Settlement reserve: ₦5,000

Assertions:
- [ ] Guest service fee is included once, not added again at checkout.
- [ ] Allocations are calculated from B, not the guest total.
- [ ] Provider's actual processing fee is recorded separately from the internal reserve.
- [ ] Caution deposit and mandatory charges are excluded from the 20% pool.
- [ ] Caution deposit receives no markup, agent reward or HAMLET revenue allocation.
- [ ] A USD/GBP/EUR-quoted booking is charged exactly the NGN guest total; Paystack shows that NGN amount and the webhook confirms it with zero variance.
- [ ] UI quote, server quote, booking snapshot and ledger agree exactly.

## 3. End-to-end scenario matrix

| ID | Scenario | Expected result | Evidence |
|---|---|---|---|
| OR-01 | Owner-direct guest booking | Approved property only; server quote stored; request is not confirmed until authorised transition and verified payment | Booking snapshot, quote, state history |
| OR-02 | Agent-managed property | Owner authorisation is required; accepted offer terms are snapshotted; agent attribution is preserved | Permission row, accepted offer, booking snapshot |
| OR-03 | Owner and agent submit same unit | One canonical property; likely duplicate is linked/reviewed; no second public listing; attribution is not lost | Duplicate-match result, property IDs, audit log |
| OR-04 | Valid payment webhook | Signature, reference, amount and currency validated; booking transitions once | Webhook event, payment ledger |
| OR-05 | Duplicate webhook replay | Idempotent replay; no duplicate ledger or booking transition | Before/after ledger count and provider reference |
| OR-06 | Underpayment / wrong currency / invalid signature | No paid state; exception is flagged and auditable | Negative webhook response, ledger exception |
| OR-07 | Completed stay and payout | Eligible beneficiary only; payout identity gate passes; operator records actual external transfer reference | Stay state, beneficiary verification, payout audit |
| OR-08 | Refund after cancellation/no-show | External refund is completed first; exact amount and reference recorded; duplicate reference cannot double-process | Provider test record, refund ledger, audit note |
| OR-09 | Clean checkout inspection | Full caution deposit refund; no deduction; transfer reference required before processed status | Inspection record, evidence, caution ledger |
| OR-10 | Damage allegation | Proposed deduction has reason/evidence; guest can dispute; admin decision is recorded; partial refund + deduction reconcile to original deposit | Evidence metadata, dispute, decision, ledger |
| OR-11 | Overdue caution refund | Outstanding liability remains visible and escalates; it is not silently closed | Queue item, ageing, escalation event |
| OR-12 | Ledger reconciliation | Reconcile guest charge/provider fee/refund record without invoking payout approval or changing amount/beneficiary | Before/after status, audit note |
| OR-13 | Permission revocation | Removed/suspended partner cannot access assigned property, guest details or financial actions | Positive and negative RLS/API tests |
| OR-14 | Private evidence access | Only booking parties and authorised operators can read signed evidence; unauthorised user cannot list/download/upload | Storage policy tests, signed URL expiry |
| OR-15 | Sensitive arrival instructions | Access details are unavailable outside the authorised booking unlock window | API/RLS tests at boundary times |
| OR-16 | Mobile and desktop journey | Guest, partner and admin flows complete without overflow, dead ends or role leakage | Browser traces, screenshots, viewport list |

## 4. Required negative tests

- [ ] Guest cannot approve own booking, confirm own payment or access another guest's booking.
- [ ] Partner cannot self-authorise a property, alter owner-defined commercial terms after acceptance, or approve own payout identity.
- [ ] Suspended partner cannot perform partner mutations even with a previously valid session.
- [ ] Non-admin cannot reconcile ledger records, record refunds or decide caution deductions.
- [ ] Admin ledger reconciliation cannot be used to mark a payout paid.
- [ ] Client-supplied totals, commission values, property IDs or payment statuses cannot override server/database authority.
- [ ] Duplicate property submissions cannot bypass server/API/database safeguards.
- [ ] A caution evidence URL expires and private bucket objects are not publicly enumerable.
- [ ] Refunds cannot be marked processed without a completed bank/Paystack reference.
- [ ] Reusing a refund reference with a different amount or booking is rejected and audited.

## 5. Financial reconciliation

For every scenario, independently calculate and compare:
1. Guest accommodation amount.
2. Mandatory charges.
3. Refundable caution deposit liability.
4. Guest service fee / allocation pool.
5. Closing-agent and direct-referrer earnings.
6. HAMLET allocation and internal reserve.
7. Actual payment-provider fee.
8. Owner payable / partner payable.
9. Refund, deduction, reversal and adjustment entries.

Every amount must reconcile to the booking's immutable commercial snapshot. Never repair a historic booking by editing its snapshot; use an audited adjustment.

## 6. Evidence template

For each test record:
- Test ID and date/time.
- Environment and commit SHA.
- Synthetic actor role and account ID.
- Property, booking and payment references (synthetic).
- Preconditions and action sequence.
- Expected result and actual result.
- Relevant database rows / RPC response / API status.
- Ledger entries before and after.
- Browser trace or screenshot where applicable.
- Pass/fail, defect severity, issue link and retest result.

## 7. Business decisions not to invent

Keep Issue #165 open until authorised decisions are recorded for:
- Legal/operational custody and segregation of refundable caution deposits.
- Checkout inspection window and refund service-level deadline.
- Cancellation, no-show, early-checkout, damage and dispute policy.
- Owner/partner payout schedule, minimum payout, reserve and dispute holds.
- Tax/statutory treatment of guest service fees, mandatory charges and partner earnings.
- Production Paystack account, marketplace collection approval, webhook secret/endpoint and refund procedure.
- Production Resend sender/domain and delivery monitoring.
- Escalation owner and evidence-retention period.

## 8. Exit criteria

- [ ] All critical scenarios pass in isolated non-production.
- [ ] All negative permission and data-integrity tests pass.
- [ ] Pricing and every ledger entry reconcile with no unexplained variance.
- [ ] Mobile and desktop browser journeys pass for guest, partner and admin.
- [ ] No open critical/high-severity defects.
- [ ] Issue #165 business decisions are approved by the authorised decision-maker.
- [ ] Release recommendation is reviewed separately; this checklist itself does not authorise production deployment or migration.
