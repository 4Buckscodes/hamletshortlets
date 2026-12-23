# HAMLET Product Requirements (Locked MVP Specification)

**Version:** 1.4  
**Decision date:** 3 November 2026  
**Status:** Product scope locked; most of Release 1 is built and deployed; live-launch dependencies remain open (§7).  
**Commercial policy:** Confirmed 20% guest service fee on the owner's agreed accommodation rate (`B`), included in displayed guest-facing stay prices; future owner service charges and media/storage quotas remain configurable and inactive pending sign-off.

**Amendments:**
- v1.4, 23 December 2026: deposit collected at checkout (owner decision); scope updated to what has been built; current state and open decisions added. No price, commission or allocation changed.
- v1.3, 19 December 2026: exchange-rate uplift retired, see `docs/adr/0001-retire-fx-buffer.md`.

**Related documents:** `PRODUCT.md` (users, brand, principles), `docs/PRICING_AND_PAYMENT_CONTRACT.md` (pricing detail), `docs/DEFINITION_OF_DONE.md` (launch gates).

## Current state (23 December 2026)
From a read-only check of hamlet.rest and the production database on this date.

| Area | State |
|---|---|
| Website | Live at hamlet.rest; its health check reports the database, HAMLET listings and partner catalogue all working. |
| HAMLET listings | 2 approved (Ikate, Yaba), both with all four checks recorded, so both show “Verified by HAMLET”. The launch floor is not set; 8–10 is suggested. |
| Partner-feed stays (RayProp) | Live: 910 Lagos stays from RayProp's live service, refreshed every 6 hours. Guests can send a request but cannot pay; payment for these stays is not built. |
| Completed bookings | None yet, and no payment recorded. |
| Currency display | Live USD, GBP and EUR rates; payment is always in naira. |
| Deposit at checkout | Deployed 23 December; not production-verified until one real booking is paid, confirmed by webhook and refunded. |
| Stay File and Wayfinder arrival guide | Database parts are in production; no host has filled in a Stay File and no nearby places have been added yet. |
| Owner-agent deals | Not available: its database part is not in production. Owner decision, 23 December: hide the page until the policy is approved. |
| Launch date | The 15 December target has passed. A new date is needed (§11). |

## 1. MVP goal
Prove HAMLET can onboard legitimate shortlet properties, connect guests to suitable accommodation, facilitate real request-to-book transactions, and maintain accountability between guests, property owners and authorised partners through listing review, booking, stay, issue resolution and settlement. HAMLET is a trusted, partner-inclusive marketplace first; advanced property-management automation remains later scope.

## 2. Launch market
- Initial market: Lagos, Nigeria.
- Abuja and Ibadan remain deferred until Lagos operations are reliable.
- Supply targets are planning targets, not permission to publish unverified inventory.
- Pilot success is measured by completed bookings, trustworthy supply, reconciled transactions, issue resolution and repeat/qualified demand—not registrations alone.

## 3. Approved commercial and booking decisions
- Booking model: request-to-book.
- Payment provider: approved provider; controlled ledger and manual reconciliation where permitted.
- **Confirmed guest pricing rule:** HAMLET's guest service fee is **20% of the owner's agreed accommodation rate (B)**, added on top of (B) and included in the displayed domestic guest accommodation price (B × 1.20). The 20% guest service fee must never be added a second time at checkout.
- **Owner services & configurable charges:** HAMLET provides property owners with access to listing, visibility, booking and property management services. Applicable service fees, verification charges, storage limits and optional paid services are communicated transparently under HAMLET's current pricing and service policies. Owner-side charges default to inactive (`DEFAULT_OWNER_COMMERCIAL_POLICY` in `src/lib/pricing.ts`) with no permanent zero-fee promise encoded.
- All pool percentages are percentage points of (B), not percentages of the pool or guest total.
- With a valid closing agent and eligible direct referrer: closing agent 10% of (B); direct referrer 2.5% of (B); HAMLET allocation 5% of (B); payment/settlement reserve 2.5% of (B). Total: 20%.
- Without an eligible direct referrer: referrer 0%; HAMLET allocation 7.5% of (B); closing agent remains 10% of (B) when validly attributed; reserve remains 2.5% of (B). Total: 20%.
- Referrer reward is 2.5 percentage points of the owner's base (B), not 2.5% of the pool or guest total. Eligibility, attribution, self-referral prevention and the configured referral window apply.
- The 2.5% reserve is an internal budget allocation, not the provider's actual fee. Actual provider fees must be reconciled against provider records; reserve shortfalls must not be silently deducted from owner proceeds or partner rewards.
- Disclosed mandatory charges are added separately and excluded from the 20% pool unless a future written decision changes this rule.
- Refundable caution deposits are itemised separately and receive no markup, agent/referral reward or HAMLET revenue allocation.
- **Deposit collection (owner decision, 23 December 2026):** the deposit is collected in the same Paystack payment as the stay. The guest pays the stay total plus the deposit. Refunds and deposit decisions on a booking can never exceed what was collected.
- **Payment window:** the guest has 2 hours to pay after acceptance. They may ask once for 30 more minutes, which the partner approves or declines.
- **Guest ID:** a guest uploads one valid ID before their first payment. Uploading unlocks payment; HAMLET reviews it afterwards. Only the guest and HAMLET admins can see it.
- **Currency:** guests pay in NGN through Paystack. USD/GBP/EUR amounts are display-only equivalents of the NGN total at the configured reference rate. HAMLET adds no exchange-rate markup, margin or buffer, and display rates never change the booking amount. Any conversion on a foreign card is applied by Paystack, the card network or the card issuer. HAMLET revenue comes only from the 20% guest service fee pool and explicitly approved revenue streams.
- Payment-processing-fee pass-through remains undecided. Do not add an extra provider fee at checkout until policy, provider support and disclosures are approved.
- Show itemised charges and the full guest total before commitment. No undisclosed checkout charges.
- Verification remains manual and evidence-based. Public reviews remain deferred; collect private pilot feedback.

### Example: (B = ₦200,000)
| Line | Amount |
|---|---:|
| Owner accommodation base | ₦200,000 |
| Closing agent (10%, if attributed) | ₦20,000 |
| Eligible referrer (2.5%) | ₦5,000 |
| HAMLET allocation (with referrer) | ₦10,000 |
| Payment/settlement reserve (2.5%) | ₦5,000 |
| Total pool | ₦40,000 |
| Guest accommodation price before mandatory charges/deposit | ₦240,000 |

Without an eligible referrer, referrer allocation is ₦0 and HAMLET allocation is ₦15,000; total pool remains ₦40,000. Agent and referral earnings remain subject to attribution, booking completion, cancellation and refund rules.

## 4. Release 1 scope
### Guest marketplace
Mobile-first discovery; supported search/filter; accurate property details and house rules; transparent pricing; booking requests/status; confirmed booking details and issue reporting. Search can also be typed or spoken in plain words, and filtered by amenity. Guests, owners and agents can reach the team on WhatsApp, or ask Horatio. After a confirmed, paid booking the guest gets the exact address, arrival guide (Wayfinder) and Stay File (host essentials, house rules, nearby places). Do not claim live availability or public reviews unless genuinely connected.

### Property onboarding and verification
Structured submissions by owners/authorised partners; record submitter and authority; capture listing facts, photos, prices, availability and evidence; duplicate checks and manual review states; only approved, non-suspended listings are public. A checked box is not proof of title or document validity. Horatio can draft listing text from a partner's own description; the partner checks it and HAMLET still reviews the listing.

Approval and verification are different. “Verified by HAMLET” appears only when all four checks are recorded: ownership, partner identity, authority to list and physical inspection.

### Partner-feed inventory (RayProp)
Outside stays supplement HAMLET's own listings. The live connection supplies listings only. **Owner decision, 23 December 2026: these stays remain request-only for launch.** HAMLET confirms dates and final price after the request. They are never presented as verified by HAMLET, and do not count toward the inventory floor. If the feed fails, HAMLET's own listings must be unaffected.

### Partner Network
One registration/sign-in experience for owners, agents, property managers, operators, co-hosts and referral partners. Partners join instantly; HAMLET verifies their identity before payouts and reviews every listing before it goes live. Role-based access, explicit property assignment/revocation and access limited to authorised properties, permitted booking data and agreed commissions. Public registration never grants admin access. Partners can share stays with tracked links, QR codes and generated flyers.

### Booking lifecycle
Requested → availability/terms review → accepted/awaiting payment with deadline → confirmed only after verified provider payment and final availability checks → completed/cancelled/expired/refunded/disputed as applicable. Prevent overlapping confirmed bookings; expire overdue holds; browser redirects, screenshots and uploaded receipts are not proof of payment.

### Payments and records
Use server-verified, idempotent provider callbacks/webhooks. Ledger must record booking reference, pricing-rule version, base, pool allocations, provider charges, deposits, refunds, status and reconciliation differences. Keep owner proceeds, 20% allocations, actual provider charges, deposits and cancellation/refund adjustments distinct. Do not assume HAMLET may hold customer funds or build an internal wallet.

### Admin, security and privacy
Admin review of properties/partners/bookings/refunds/issues; evidence-based issue handling; audited status/permission/financial changes; server/database-enforced permissions; server-only provider secrets; data minimisation, retention and breach procedures; meaningful loading/error/pending states.

## 5. Explicitly deferred
Instant booking and advanced calendar sync; public reviews; automated listing approval, document checking or fraud decisions by AI (drafting help and voice search are in scope); dynamic pricing and advanced analytics; broader cleaning/maintenance marketplace and loyalty; Abuja/Ibadan expansion; owner-agent deals until fee, custody and cancellation policy is approved (`docs/HYBRID_COMMERCIAL_MODEL.md`); payment for partner-feed stays (needs RayProp's written booking and refund terms, an approved payment order and new development, see `docs/RAYPROP_LIVE_BOOKING_INTEGRATION_READINESS.md`); showing blocked days inside the guest calendar; provider-fee pass-through until policy and provider support are approved.

## 6. Central pricing rule
Use one shared pricing authority for search, property, partner previews, booking, checkout, receipts, dashboards and server-side quotes. Inputs: discounted accommodation base (B), mandatory charges, deposit, attribution eligibility and quote currency/configuration. Outputs: 20% pool, each allocation, mandatory charges, deposit, display-currency equivalent and its expiry where relevant, guest total (NGN) and owner proceeds. Never duplicate formulas in UI or trust client-submitted totals. Store the rules version and auditable allocation data.

## 7. Launch dependencies
All stay open until there is written evidence. On 1 December 2026 the founder treated Paystack live keys, published legal pages, email and domain cutover as done; the real paid booking is the proof. The launch gates are in `docs/DEFINITION_OF_DONE.md`.

1. Nigerian legal review of marketplace role, agreements, fee disclosures, cancellation/refund/no-show/damage rules and applicable Lagos requirements.
2. Provider onboarding and confirmation of supported settlement/fee handling.
3. Written provider-fee policy, including taxes and payment-method differences.
4. Privacy notice, access/retention controls and applicable NDPA/NDPC review.
5. SOP for availability, check-in, support, refunds, chargebacks, owner settlement and partner rewards.
6. Support coverage and escalation ownership.
7. Production configuration, admin provisioning, migration review, backups (including one real restore), monitoring and end-to-end tests. See `docs/resilience/RESILIENCE_REGISTER.md`.
8. Test pool attribution, completion milestones, cancellation/refund reversals and ledger reconciliation.
9. One real-money booking (stay plus deposit) paid, confirmed by webhook, refunded and reconciled.
10. Inventory floor agreed and met with HAMLET-approved listings.

## 8. Implementation order
Stabilise branch and tests; verify Supabase/auth/roles; finish property intake/review; verify booking lifecycle/overlap; verify central 20% pricing, pool, payment and ledger; finish refunds/issues/audit; run test-mode end-to-end guest/partner/admin scenarios; complete legal/payment/privacy/operations sign-off before live Lagos pilot.

## 9. Acceptance criteria
- Unapproved/suspended/duplicate listings cannot be published as approved.
- Partners see only authorised properties/data.
- Booking requests are not prematurely confirmed and overlapping confirmed bookings are prevented.
- Only verified provider webhook can confirm payment.
- All surfaces and server quotes use the same central calculation.
- Guest accommodation price is (B + 20% × B), included in displayed stay pricing and never charged twice at checkout.
- Allocations reconcile to 20% of (B): agent 10% when attributed, referrer 2.5% when eligible, HAMLET 5% with eligible referrer or 7.5% without, reserve 2.5%.
- Owner commercial charges remain configurable (`DEFAULT_OWNER_COMMERCIAL_POLICY`) and inactive by default; no active page promises permanent 0% owner fees.
- Mandatory charges and deposits remain separate; deposit receives no markup.
- The amount charged equals the NGN guest total plus the refundable deposit in every display currency, with no exchange-rate markup; provider fee is not silently charged twice or while undecided.
- Refunds and deposit decisions never exceed the amount collected.
- Exact address and arrival details are hidden until the booking is confirmed and paid.
- Guest ID documents are visible only to the guest and HAMLET admins.
- A partner-feed failure does not hide or slow HAMLET's own listings.
- Payments, refunds, disputes and adjustments are auditable; access/security/privacy controls and end-to-end tests pass.
- Product makes no false claims about inventory, availability or verification.

## 10. Product honesty
Do not present sample properties as real inventory, imply live availability or claim verification not completed. The interface may be polished, but must truthfully represent connected and operational features.

## 11. Open decisions for the owner
1. New launch date.
2. Inventory floor: how many approved listings, and in which areas.
3. Named owners for host onboarding, verification visits, support, daily payment reconciliation and the rollback call.
4. Deposit refund deadline, and the rules for damage deductions.
5. Who pays provider fees.
6. Owner-agent deals: approve the fee, custody and cancellation policy before they are released. The page is to stay hidden until then.
