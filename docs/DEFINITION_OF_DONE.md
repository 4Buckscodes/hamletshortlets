# HAMLET.REST — Definition of Done (Public Launch)

**Drafted:** 1 December 2026 · **Target:** public launch with live payments by **~15 December 2026**
**Status:** DRAFT — agreed in interview, open items at the bottom.

## Finish line
Real guests can find, book and pay for real, verified Lagos listings on the production domain, and every naira is accounted for.

## Treated as done / out of scope as blockers (founder-confirmed, still evidenced by the paid-booking test)
- Paystack live keys and webhook
- Legal, privacy and refund policy published
- Email notifications working
- Domain cutover and rollback path

> `docs/RELEASE_READINESS.md` still lists these as open. Update it to match once the paid-booking test passes.

## Launch gates (all required)
1. **Schema verified** — production migrations and RPCs checked against `docs/DATABASE_RELEASE_CHECKLIST.md`.
2. **Real paid booking by the team** — a genuine live-money booking and a refund, end to end, with the Paystack reference traced through to the ledger.
3. **E2E suite green** — Playwright covers guest, partner and admin paths, including failed payment, expiry, cancellation and refund. `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e` all pass.
4. **Ledger reconciles** — payments, allocations (agent / referrer / HAMLET / reserve) and Paystack settlement match to the naira.
5. **Inventory floor met** — launch with the HAMLET-owned approved listings available at the date (floor to be set, see open items). Only HAMLET-owned listings count: they are the ones that can be paid for through Paystack. No sample or fake listings public. Onboarding continues after launch toward 20+.
   - Production held **2** approved HAMLET listings on 8 Dec (Ikate, Yaba).
   - ~913 RayProp partner stays are also shown, from the provider's **sandbox**. Founder decision (8 Dec): leave as is; they are expected to become live once the live provider API is connected. They do not count toward the floor until then, and today they produce booking requests only (no payment).
6. **Smoke check on production** — search, listing page, booking request, payment, confirmation, host and admin views.

## Explicitly after launch (week 1)
- Outside-guest pilot: a handful of real guests complete bookings unaided; fix what blocks them.
- Grow inventory from the launch floor to 20+ (self-serve partner flow plus admin-assisted entry).

## 30-day success measure
**Host/guest repeat:** hosts keep listing and guests return or refer.
Repeat behaviour is slow to show in 30 days, so track leading indicators too (see open items).

## Not required for "done"
Anything not on the gates above. New features go to a post-launch list unless they unblock a gate.

## Open items
- [ ] **Inventory floor:** set a number (suggested 8-10 verified listings) and which Lagos areas.
- [ ] **Owners:** nobody is assigned yet to host onboarding, verification visits, or the support inbox. Name one person for each before work starts.
- [ ] **Exact launch date:** confirm the hard date and what is tied to it.
- [ ] **Leading indicators for repeat:** e.g. share of hosts with a second listing or calendar updates, guests who book a second time, referral-code uses.
- [ ] **RayProp live API:** date for switching from sandbox to live (needs a live key and code changes where `sandbox` is hard-coded), and whether partner stays stay request-only or become payable.
- [ ] **Rollback owner:** who decides to pull the plug, and on what trigger (e.g. any unreconciled payment).
- [ ] Update `docs/RELEASE_READINESS.md` to reflect this definition.
