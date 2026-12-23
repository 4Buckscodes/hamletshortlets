# HAMLET.REST — Authoritative Pricing, Currency & Payment Contract

**Code authority:** `src/lib/pricing.ts`, `src/lib/currency.tsx`; database mirror: `public.enforce_booking_request_integrity()`, `public.refresh_booking_fx_quote()`, `public.confirm_booking_payment_webhook()`  
**Business authority:** `MVP_SPECIFICATION.md` v1.3  
**Rules version:** `v3_20pct_guest_fee_no_fx_markup` (introduced by migration `20261219140000_retire_fx_buffer.sql`)  
**Superseded rules version:** `v2_20pct_markup_10pct_fx_buffer` — historical bookings only; see `docs/adr/0001-retire-fx-buffer.md`

## 0. Principles
1. Listings are priced by owners/partners in Nigerian naira (NGN).
2. **HAMLET adds no exchange-rate markup, margin, buffer, padding or conversion charge of any kind.** There is no FX configuration value, environment variable or admin control that can raise a displayed or charged amount.
3. **Display currency and payment currency are distinct.** USD, GBP and EUR amounts are display-only equivalents (`NGN total ÷ reference rate`). They never change what the guest is charged.
4. **The only amount charged through Paystack is the domestic NGN stay total plus the refundable caution deposit** (`bookings.guest_total + bookings.refundable_deposit`), as one payment in NGN, in kobo. Paystack, the card network and the card issuer decide what conversion, if any, applies to a foreign card on that NGN charge. HAMLET does not predict, add to or guarantee it.
5. HAMLET revenue comes only from the 20% guest service fee pool (§2) and other explicitly approved revenue streams. Revenue calculations contain no FX term.

## 1. Confirmed guest pricing & owner commercial policy
HAMLET's confirmed guest service fee is **20% of the owner's agreed accommodation rate (B)**:
- domestic guest accommodation price = (B × 1.20), included once in the displayed guest-facing stay price and never added a second time at checkout;
- owner accommodation rate (B), guest service fee (20% of B), guest-facing total, payment processing costs, agent earnings / commercial allocations, and refundable caution deposits remain distinct;
- owner commercial charges (`DEFAULT_OWNER_COMMERCIAL_POLICY` in `src/lib/pricing.ts`) are configurable and inactive by default — HAMLET never encodes or publishes a blanket promise of permanent 0% owner fees;
- pool percentages are percentage points of (B), not percentages of the pool or guest total.

Public owner-services policy copy:
> "HAMLET provides property owners with access to listing, visibility, booking and property management services. Applicable service fees, verification charges, storage limits and optional paid services will be communicated transparently under HAMLET's current pricing and service policies."

## 2. Pool allocations

| Allocation | Eligible referrer | No eligible referrer |
|---|---:|---:|
| Closing agent, when validly attributed | 10% of (B) | 10% of (B) |
| Direct referrer, when eligible | 2.5% of (B) | 0% |
| HAMLET allocation | 5% of (B) | 7.5% of (B) |
| Payment/settlement reserve | 2.5% of (B) | 2.5% of (B) |
| **Total** | **20% of (B)** | **20% of (B)** |

The referrer reward is 2.5 percentage points of (B), not 2.5% of the pool or guest total. Apply configured attribution, self-referral prevention, referral window and earning-milestone rules. Agent/referrer rewards must be adjusted consistently for cancellations and refunds.

The 2.5% reserve is an internal budget allocation, not the provider's actual fee. Reconcile actual provider charges separately. Do not silently deduct reserve shortfalls from owner proceeds or partner rewards.

Example for (B = ₦200,000): guest accommodation price ₦240,000; pool ₦40,000. With eligible agent and referrer: ₦20,000 agent, ₦5,000 referrer, ₦10,000 HAMLET, ₦5,000 reserve. Without eligible referrer: ₦20,000 agent, ₦0 referrer, ₦15,000 HAMLET, ₦5,000 reserve.

Allocations, partner commissions, owner proceeds, refunds and settlements are functions of NGN amounts only. Their inputs contain no currency, rate or FX field, so no display currency can change them.

## 3. Mandatory charges and deposits
Disclosed mandatory charges are added separately and excluded from the 20% pool by default. Refundable caution deposits are itemised separately and receive 0% markup and no agent/referrer reward or HAMLET revenue allocation. The deposit is collected in the same Paystack payment as the stay (owner decision, 2026-12-23); `guest_total` never includes it, and `bookingAmountDueNgn` gives the sum guests see. Refunds and deposit decisions on a booking can never add up to more than that sum. Maintain a distinct deposit ledger and inspection/refund workflow. A deposit shown in a foreign currency is converted for display exactly like any other amount.

## 4. Currency display (display-only)
- The reference rate comes from `public.currency_exchange_rates` (`currency`, `currency_pair`, `ngn_per_unit`, `source`, `effective_at`, `expires_at`, `is_active`). It is populated by the `fx-rates-refresh` edge function (provider rates, 6-hourly, 48-hour validity, refuses a >25% jump) or set by an admin through `upsert_exchange_rate_config`. The table has no buffer/margin column.
- Display amount = `round(NGN total ÷ ngn_per_unit, 2)`. `calculateInternationalStayQuote` and `calculateBookingCurrencyQuote` implement this in TypeScript; `enforce_booking_request_integrity` and `refresh_booking_fx_quote` implement it in the database. Both write `quoted_guest_total = converted_base_amount` and `settlement_total_ngn = guest_total`.
- The snapshot (`quote_currency`, `currency_pair`, `exchange_rate_ngn_per_unit`, `exchange_rate_source`, `exchange_rate_timestamp`, `quote_expires_at`) is recorded for audit and so the guest sees a stable figure. It expires after 30 minutes; checkout is refused with `quote_expired` until the guest refreshes it or switches to NGN. The NGN amount does not change on refresh.
- Never invent a rate. If the rate is missing, inactive, non-positive or expired, the quote falls back to NGN (`ok = false`, `fallbackReason`) and the UI shows naira. The EUR row is inactive until a real rate exists.
- Known limitation: `buildDefaultExchangeRates()` supplies fixed reference rates (`DEFAULT_NGN_PER_USD`, `DEFAULT_NGN_PER_GBP`) as a client-side display fallback when Supabase is unreachable. They only affect a non-binding display estimate, never a booking record or charge, but they are hard-coded and should be replaced by an explicit "rate unavailable — showing naira" state (open follow-up, see audit report).

## 5. Single calculation authority
`src/lib/pricing.ts` is the only application-level pricing authority. All cards, property details, partner previews, booking requests, checkout, receipts, dashboards and server handlers must reuse it or a validated server-side wrapper. Do not write independent markup/commission/currency formulas in components. Do not trust client-submitted totals; recompute from stored property prices, dates, mandatory charges, deposit, currency configuration and eligible attribution. Record the rules version and auditable allocation/quote data.

## 6. Booking and payment verification
1. Server validates listing approval, capacity, dates and availability, then calculates the authoritative quote.
2. A booking request is not confirmation or proof of payment.
3. An authorised partner may accept, moving the booking to `awaiting_payment` with a deadline/hold.
4. Checkout initialization (`supabase/functions/paystack-initialize`) verifies guest ownership, state and deadline; the amount is `(guest_total + refundable_deposit) × 100` kobo, currency `NGN`, read from PostgreSQL. Client-sent amounts are ignored. Foreign-currency fields in the booking snapshot are returned for display and never read for the amount.
5. Browser return, screenshot or uploaded receipt never marks a booking paid.
6. Only the verified provider webhook may confirm payment after signature, status, reference, currency (`NGN`) and amount checks; the expected amount is `guest_total + refundable_deposit`. Under-payment is flagged and the booking is held; any other variance is recorded; processing is idempotent.
7. The provider reference bound at initialization (`paystack_checkout_reference_binding`) must match the webhook reference.
8. Admin refund/payout actions must be described as ledger/reconciliation records unless actual provider execution is verified.

## 7. Provider fees and ledger
Provider-fee pass-through remains undecided. Do not add a provider fee to checkout until the policy and disclosures are approved; do not double charge or represent an estimate as an actual fee. The ledger distinguishes owner base/proceeds, each pool allocation, mandatory charges, caution deposit/refund, actual provider fee/reserve variance, cancellation/refund adjustments, payment references, status and audit actor. No ledger line is written for currency conversion.

Historical records: bookings priced under `v2_20pct_markup_10pct_fx_buffer` keep their stored values, including the legacy `international_buffer_*` columns on `bookings` and any `international_buffer` rows in `booking_payment_records`. These are read-only history. No code path writes a non-zero value to them, no code reads them for pricing, and `record_ledger_adjustment` no longer accepts the `international_buffer` type.

## 8. Required tests
Implemented in `src/lib/pricing.test.ts`, `src/lib/consolidatedDomain.test.ts`, `src/lib/fxBufferRetired.test.ts`, `supabase/functions/paystack-initialize/handler.test.ts`, `supabase/tests/fx_buffer_retirement.test.ts`, `supabase/tests/consolidated_brief_e2e.test.ts`, `supabase/tests/euro_support.test.ts`, `supabase/tests/endpoints-and-ux-parity.test.ts`:
- (B=₦200,000) gives guest accommodation price ₦240,000 and guest service fee ₦40,000.
- Guest service fee is included once and never charged twice at checkout.
- With referrer: allocations ₦20,000 / ₦5,000 / ₦10,000 / ₦5,000; without: ₦20,000 / ₦0 / ₦15,000 / ₦5,000.
- Owner accommodation rates remain distinct from guest-facing totals; payment processing costs are not mixed into the 20% fee.
- A USD/GBP/EUR quote equals the NGN total ÷ rate to the cent, and `settlement_total_ngn == guest_total` for every currency.
- Paystack initialization charges exactly `(guest_total + refundable_deposit) × 100` kobo for a foreign-currency booking.
- The webhook expects exactly `guest_total + refundable_deposit`, flags a one-naira under-payment, and writes no currency line.
- Client-supplied legacy buffer values are discarded; the exchange-rate table has no buffer column; no database function reads a buffer.
- Unpaid legacy bookings are rebased to the NGN amount; paid/confirmed/cancelled history is untouched.
- A repository scan fails if the retired mechanism reappears in code, configuration, prompts or active documentation.
- Browser return cannot confirm payment; webhook checks are idempotent; UI and server quote agree.

## 9. Launch gate
**Release record, deposit at checkout: deployed 2026-12-23 with owner approval, not yet production-verified.**
Website `14f3398`, `paystack-initialize` v28, `booking-notifications` v29, and the migration
`20261223100000_deposit_collected_at_checkout.sql`. Production records that migration as version `20261223085408`,
so `supabase db push` will list the file as pending: reconcile the history with owner approval instead of assuming it
was not applied. The live function bodies were compared with the repository and match. To become production-verified it
needs one real booking paid (stay + deposit), confirmed by the webhook, and refunded. To undo: run the matching file in
`supabase/rollbacks/`, then restore the previous `paystack-initialize`, then the previous website.

Commercial pricing sign-off is complete. Production readiness still requires verified provider secrets/webhook, deployed migrations/RPCs (including `20261219140000_retire_fx_buffer.sql`), real approved inventory, end-to-end payment tests, ledger reconciliation, legal disclosures, cancellation/refund policy and operational ownership. Confirm with Paystack in writing which currencies, payment channels and settlement behaviour the HAMLET merchant account supports before describing any foreign-card route to guests beyond the cautious wording in `app/foreign-card-payment/page.tsx`.
