# HAMLET Hybrid Commercial Model — Implementation Contract

**Status:** Founder-selected commercial architecture; detailed fee payer and operational custody policy remain subject to explicit approval.
**Applies to:** New bookings after a versioned cutover only. Existing bookings retain their stored pricing and allocation snapshots.

## 1. Decision

HAMLET will support two compatible commercial paths:

1. **Owner-defined agent deal:** an owner/authorised manager publishes a deal; an agent accepts it; the accepted terms are snapshotted against eligible bookings.
2. **Standard HAMLET referral:** the existing share-link attribution and partner referral workflow continues for bookings without an accepted owner-defined deal.

The owner-defined deal and the standard closing-agent commission are mutually exclusive for the same closing agent on the same booking. A single partner identity cannot collect both closing-agent and direct-referrer rewards for one booking.

## 2. Preserve the live pricing baseline during migration

The current production contract in `src/lib/pricing.ts` is `v3_20pct_guest_fee_no_fx_markup` (it replaced `v2_20pct_markup_10pct_fx_buffer`, which survives only on historical bookings):

- 20% guest service fee on the owner accommodation base, charged once.
- Current standard closing-agent allocation: 10% of the owner accommodation base, paid from the service-fee pool.
- Current eligible direct-referrer reward: 2.5% of the owner accommodation base.
- Current payment reserve budget: 2.5% of the owner accommodation base, reconciled to actual provider cost.
- Foreign-currency amounts are display-only equivalents with no exchange-rate markup; the charge is always the NGN total.
- Caution deposits are not accommodation revenue, service-fee base, agent commission base, referral reward base or HAMLET revenue.

Do not reinterpret the 20% as a new additional platform charge. Do not add a separate 3% fee on top of the current model. The 2–3% effective platform revenue target in market-validation planning is a business target, not sufficient authority to introduce another guest charge.

## 3. Owner-defined deal calculation

For owner accommodation base (B):

- Deal may be a percentage in basis points or a fixed NGN amount per stay.
- Percentage/fixed amount is applied to accommodation base only; cleaning and mandatory charges are not part of the commission base unless a later signed contract explicitly says otherwise.
- Owner-agent commission is deducted from owner accommodation proceeds.
- The deal agent receives that commission once.
- The same agent's standard 10% closing-agent allocation is suppressed for that booking.
- Existing distinct eligible direct-referrer reward may remain, funded from the existing guest service-fee pool, subject to anti-duplication and allocation caps.
- Owner proceeds = accommodation base − owner-agent deal commission + eligible owner pass-through mandatory charges.
- HAMLET service-fee pool remains separately reconciled. The agent deal must not silently be deducted from it as well.

Example, purely illustrative:
- Owner accommodation base: ₦200,000
- Accepted owner-agent deal: 30% = ₦60,000
- Owner accommodation proceeds: ₦140,000
- Existing guest service fee at 20%: ₦40,000
- Standard closing-agent allocation for that same agent: ₦0
- Payment reserve budget at 2.5%: ₦5,000
- HAMLET allocation before actual processing cost: ₦35,000
- Caution deposit: separate, added to guest payable amount, never included in the above calculations.

## 4. Guest total and checkout invariants

`guest payable total = accommodation base + guest service fee + mandatory charges + refundable caution deposit`.

The 20% fee is included once. Checkout must not add it again. Foreign-currency display conversion is calculated on the NGN amount only and never changes it. The deposit is converted separately for display.

The 3% platform-fee question is not activated by this decision. If the founder later approves a separate 3% fee, the policy must state payer, base, timing, tax/processor treatment and whether it replaces or supplements another fee. It must never be inferred from the hybrid selection.

## 5. Caution-deposit state and custody

Caution deposits remain a separate liability-style record, not booking income:

- `due` → `collected` → `under_inspection` → `refund_pending` → `refunded`
- Alternative decision: `deduction_proposed` → guest notified / evidence attached → `partially_refunded` or `deducted` after review/dispute policy.
- Cancellation before collection: deposit remains due/void; no owner income.
- Cancellation after collection: deposit is not automatically forfeited; refund/retention follows the published policy and documented decision.
- Any deduction needs reason, evidence, amount, decision-maker, timestamp, guest notification and dispute path.
- Refund and collection references must be idempotent and auditable.
- Never pay a caution deposit out as owner proceeds or include it in partner earnings.

The existing `booking_caution_deposits` table and `transition_caution_deposit` RPC are already present. Extend their workflow and UI rather than creating a competing deposit source of truth.

## 6. Required implementation sequence

1. Keep existing `v2_20pct_markup_10pct_fx_buffer` bookings untouched (historical, read-only).
2. Add owner deal offers, acceptance, expiry/revocation, owner authority checks and immutable accepted-term snapshots.
3. Add versioned booking allocation snapshot fields for owner deal ID, deal type, rate/amount, agent identity, owner proceeds, fee pool, reserve, direct-referrer reward and caution deposit.
4. Update the single authoritative server/database booking calculation and ensure the webhook consumes the same snapshot.
5. Add ledger rows with distinct record types: owner accommodation proceeds, owner-agent deal commission, standard closing-agent commission, direct-referrer reward, partner-network referral reward (if eligible), HAMLET allocation, provider processing fee, caution collection, caution refund and caution deduction.
6. Prevent duplicate commissions by unique booking + beneficiary + earning type and by the mutual-exclusion rule above.
7. Update owner, agent, admin and guest UI from ledger/snapshot data, never client-side recomputation.
8. Extend RLS, RPC permission checks, audit logs and tests.
9. Pilot with test users and small transaction values; reconcile payment provider settlements before activating real owner deals.
10. Cut over only after QA and written fee/custody/cancellation policy approval.

## 7. Database and application gaps found in current audit

- Existing `bookings` stores legacy allocation fields including `closing_agent_commission_ngn`, `direct_referrer_reward_ngn`, `hamlet_allocation_ngn`, `payment_reserve_ngn` and `actual_payment_fee_ngn`.
- Existing `booking_payment_records` is the payout ledger and supports beneficiary and payout status.
- The `owner_agent_deal_offers` migration adds owner-authorised open offers, optional agent targeting, percentage/fixed terms, expiry, withdrawal and an authenticated acceptance RPC. A subsequent migration snapshots accepted terms onto eligible new bookings, nets the owner accommodation ledger entry, creates a separate owner-agent commission payable and reverses pending/approved payables on cancellation, no-show or refund. Completed stays remain subject to admin payout approval.
- Partner earnings now distinguishes owner-agent commissions awaiting stay completion from payout-pending amounts on completed stays. The ledger remains the source of truth; UI totals must not treat contingent commissions as payable.
- Existing `property_access` includes `commission_rate` and `commission_note`, but this alone is not an offer/acceptance workflow or immutable deal snapshot.
- Existing `booking_caution_deposits` stores deposit amount, status, deductions, refunds, evidence and decision metadata.
- Existing share engine implements partner attribution and performance tracking.
- The production database is on Supabase Postgres 17.11.0.003. Supabase's 2026 Data API change means newly added public tables must not assume automatic API exposure; explicitly manage grants and RLS.

## 8. Launch blockers requiring explicit founder / legal / payment approval

- Who bears any separately approved 3% platform fee (guest, owner, or a disclosed split) and whether it replaces another fee.
- Actual deposit collection/custody route, refund deadline and who holds funds.
- Cancellation, no-show, early-checkout, recovered-night and damage-deduction rules.
- Whether owner-agent deals can be fixed per stay, percentage, or both at launch (this implementation contract supports both).
- Provider settlement and payout timing, reserves, chargebacks and tax treatment.
- Whether network recruitment rewards stack with deal/closing/referrer earnings; default safe rule is no duplicate beneficiary/earning event and explicit budget cap.

## 9. Acceptance tests

- ₦200,000 base + 30% owner deal yields ₦60,000 agent deal, ₦140,000 owner accommodation proceeds and no standard 10% closing commission for that same agent.
- No owner deal retains existing 10% standard closing allocation when an eligible closing agent is present.
- Distinct eligible direct referrer can receive 2.5%; same person as closing agent cannot.
- Deposit changes only guest payable total and deposit ledger, not accommodation/commission/platform calculations.
- Duplicate payment webhook creates no duplicate booking, ledger or payout.
- Cancellation never automatically turns a refundable caution deposit into owner revenue.
- Existing bookings retain original pricing rules version and historic allocations.
