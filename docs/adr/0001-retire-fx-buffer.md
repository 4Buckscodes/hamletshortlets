# ADR 0001 — Retire the FX buffer

**Status:** Accepted and implemented on branch `claude/sleepy-fermi-ixbr4g` (19 December 2026). Not yet deployed.  
**Supersedes:** pricing rules version `v2_20pct_markup_10pct_fx_buffer`  
**Introduces:** pricing rules version `v3_20pct_guest_fee_no_fx_markup`

## Context
Under `v2`, a guest who viewed a price in USD, GBP or EUR saw `(NGN total ÷ reference rate) × 1.10`. The same 10% was also added to the naira amount that was actually charged: `settlement_total_ngn = guest_total + 10% × guest_total`, and `paystack-initialize` sent that figure to Paystack as an NGN charge. The buffer therefore changed what the guest paid, was computed in three places (TypeScript, the booking trigger, the quote-refresh RPC), was enforced again by the payment webhook, produced its own ledger line, and was explained to guests, search engines and an on-site assistant as "a single 10% FX buffer".

HAMLET is not a currency business. Paystack is the payment processor and handles any conversion applicable to the payment route. HAMLET's revenue is the 20% guest service fee pool and other explicitly approved streams.

## Decision
1. HAMLET adds **no** exchange-rate markup, margin, buffer, padding or conversion charge, under any name.
2. Foreign-currency amounts are **display-only**: `NGN total ÷ reference rate`. They never change a booking amount.
3. The only amount charged is the domestic NGN total (`bookings.guest_total`), in NGN, in kobo. `settlement_total_ngn` is kept as an audit snapshot and equals `guest_total`.
4. Display rate configuration (`currency_exchange_rates`) carries no buffer value.
5. Historical bookings and ledger rows priced under `v2` are preserved unchanged and are read-only history.

## Consequences
- International guests are charged less than before for the same listing (the 10% is gone). The 20% pool, owner proceeds and partner commissions are unchanged: they were always computed on the owner's rate (B), never on the buffered amount.
- A foreign card may still be converted by Paystack, the card network or the issuer. HAMLET does not predict or guarantee that conversion; copy says so.
- `buffer_rate` is dropped from `currency_exchange_rates`. The `bookings.international_buffer_*` columns and the `international_buffer` ledger/record type remain **only** so historical rows stay valid and auditable; `record_ledger_adjustment` no longer accepts the type and the booking trigger forces the columns to 0.
- Unpaid bookings (`requested`, `checking`, `awaiting_payment`) are rebased to the NGN amount by the migration. Production inspection on 19 December 2026 found none carrying a buffer.
- Deploy order: apply `20261219140000_retire_fx_buffer.sql`, then deploy the application and edge functions. Old application code against the new schema degrades to default display rates (its `buffer_rate` select fails and is caught) and its checkout still charges an NGN amount equal to `guest_total`; new application code against the old schema would still be charged a buffered amount by the old webhook, so the migration must go first.
- A Paystack session initialised under `v2` and paid after deploy will arrive as an over-payment against the new expected amount. The webhook records the variance; operations should refund the difference.

## Alternatives rejected
- *Hide the buffer in the UI only* — leaves the charge and the ledger behaviour intact; explicitly out of scope.
- *Set the buffer to 0%* — keeps the mechanism, the configuration and the instructions alive and invites a later change.
- *Drop the historical columns/ledger type* — would destroy auditable financial history.
