# HAMLET.REST — Two-Week Plan to Launch (7–20 December 2026)

Companion to [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md). Launch target is **Tuesday 15 December**. The first eight days (7–14 Dec) get the six launch gates green. The last six days (15–20 Dec) are launch, the guest pilot, and growing inventory.

## Assumptions (change these if wrong)
- Owners are **not yet named**. Every human task below says `[owner]`. Name them on Day 1 or the plan does not start.
- Inventory floor is **8 verified listings** at launch (DoD suggestion; not yet confirmed), growing to 20+ by 20 Dec.
- Paystack live keys, legal pages, email and domain are treated as done (founder-confirmed). Gate 2 (the real paid booking) is what proves it.
- Claude does the engineering and test work. Anything needing the Paystack dashboard, Supabase secrets, production credentials, hosts or a real card is a human task.

## Where we start (checked 7 Dec)
- `npm run lint` clean. **545 unit tests pass across 81 files.**
- Existing Playwright specs (17 tests in `e2e/`) cover layout, search, sign-up and crawler routes. **None covers the booking lifecycle**: request, accept, pay, failed payment, expiry, cancellation, refund. DoD gate 3 is therefore the largest engineering gap.
- Booking and Paystack logic is covered by unit and Supabase tests (`src/lib/pricing.test.ts`, `supabase/tests/*`, `booking_lifecycle.test.sql`), but nothing has run against a real payment provider end to end.
- `docs/PAYSTACK_CONNECTION_CHECKLIST.md` records **zero webhook events received** as of 30 Oct. As far as the repo shows, no payment has ever completed through this system. The Day 8 test-mode run is the first real evidence.
- The checklist forbids testing on production credentials. A **separate test Supabase project plus Paystack Test Mode** is needed. Whether one exists is unknown.

## Tracks
| Track | Who | Goal |
|---|---|---|
| A. Engineering | Claude | Lifecycle E2E, reconciliation check, schema verification, bug fixes |
| B. Money proof | `[owner: Paystack/finance]` | Test-mode run, then the real paid booking and refund |
| C. Inventory | `[owner: host onboarding]` | 8 approved at launch, 20+ by 20 Dec |
| D. Ops | `[owner: support/ops]` | Support inbox, runbooks, rollback call |

## Day by day

### Mon 7 Dec — Decide and baseline
- **All:** name the four owners, confirm the floor (8?) and the date. Update the Open items in the DoD.
- **C:** count approved listings today and list every host in the pipeline with their status (invited, submitted, in review, approved).
- **B:** confirm a test Supabase project and Paystack Test Mode exist; if not, create them.
- **A:** merge `main` into the working branch (done), baseline recorded above. Draft the lifecycle E2E scenario list.
- **Exit:** owners named; listing count known.

### Tue 8 Dec — Schema and staging
- **A:** read-only comparison of production migration history against `supabase/migrations/` (the history was repaired 28 Nov; three migrations are intentionally pending). Run Supabase advisors for RLS and security issues. Write results into `DATABASE_RELEASE_CHECKLIST.md`. **Gate 1.**
- **B:** deploy `paystack-initialize` and `paystack-webhook` to the test project, set the test secret, register the test webhook, point a preview deploy at it.
- **C:** onboarding batch 1 (hosts submit or are entered via admin).
- **Exit:** schema verified or a list of required migrations (needs owner approval before applying); staging payment path reachable.

### Wed 9 Dec — Payment scenarios in test mode
- **B + A:** run the checklist in `PAYSTACK_CONNECTION_CHECKLIST.md`: success, failed, abandoned, expired, invalid signature, wrong amount, duplicate event, page refresh and replay. Record each result with the Paystack reference.
- **A:** write the matching automated tests for every scenario that can run without a card (signature, amount, duplicate and expiry cases against the webhook and booking RPCs).
- **C:** admin approves batch 1.
- **Exit:** every checklist scenario recorded pass/fail; failures become tickets.

### Thu 10 Dec — Cancel, refund, ledger
- **A:** cancellation and refund flows end to end on staging. Write the **reconciliation query/script**: for each paid booking, accommodation, service fee, agent, referrer, HAMLET, reserve and any caution deposit sum to the amount paid, and the provider fee is recorded from Paystack data. **Gate 4 groundwork.**
- **B:** compare the script's output with the Paystack dashboard for the test transactions.
- **C:** onboarding batch 2.
- **Exit:** reconciliation matches to the kobo on all test bookings.

### Fri 11 Dec — Lifecycle E2E green
- **A:** Playwright specs for guest, partner and admin lifecycle on staging; fix what they find. `lint`, `test`, `build`, `test:e2e` all pass. **Gate 3.**
- **C:** approve batch 2; inventory count against the floor.
- **Checkpoint 1 (end of day):** if payment scenarios or lifecycle E2E are not green, stop adding features and fix only these. If still red on Mon 14, move the launch date.

### Sat 12 – Sun 13 Dec — Buffer
- No planned work. Use for overruns only.
- **D:** write the runbooks: how to disable payment initiation (rollback), who decides, support inbox rota, refund procedure. Pull-the-plug trigger: any unreconciled payment.

### Mon 14 Dec — Freeze and production prep
- **A:** code freeze on `main` except launch-blocking fixes. Final production schema check (repeat of Tue 8). Run `npm run verify:cutover`.
- **B:** confirm the production Paystack secret is the Live key and webhook is registered for `charge.success` (masked check, never paste values). Write the smoke-test runbook: approved amount, test listing, named operator, reconciliation plan, rollback contact.
- **C:** inventory at the floor; every public listing is real, with photos and correct price.
- **D:** support inbox live; runbooks reviewed.
- **Checkpoint 2 (go/no-go for tomorrow):** gates 1, 3, 4, 5 green; runbooks done.

### Tue 15 Dec — Launch day
- **B (morning):** **real paid booking and refund on production** by the team, following the runbook. Reconcile against Paystack. **Gate 2 and Gate 4 on production.**
- **A:** production smoke check (search, listing, booking request, payment, confirmation, host and admin views). **Gate 6.**
- **All:** go/no-go. If every gate is green, announce. If the paid booking fails, disable payment initiation per the runbook and keep bookings in request state.
- Update `RELEASE_READINESS.md` to reflect the result.

### Wed 16 – Sun 20 Dec — Pilot and growth
- **C:** onboard toward 20+; assisted entry via admin plus self-serve, 2–4 listings a day.
- **Pilot:** ~5 outside guests book unaided. Watch where they stall; Claude fixes blockers same day.
- **B/D:** reconcile every payment daily; handle support within the day.
- **Track leading indicators for repeat:** hosts adding a second listing or keeping calendars current, guests booking a second time, referral-code uses.
- **Sun 20 Dec:** review against the DoD; list what is left; decide next sprint.

## Go / no-go rules
- Any unreconciled payment pauses launch (or pauses payments if already live).
- A gate is green only with evidence: test output, Paystack references, a query result, or a dated note. "Looks fine" does not count.
- New features during 7–15 Dec only if they unblock a gate.

## Risks
| Risk | Effect | Mitigation |
|---|---|---|
| Owners unassigned | Inventory and money proof do not happen | Name owners Mon 7 |
| No test Supabase/Paystack test setup | Cannot run Wed 9–Thu 10 | Create Mon 7–Tue 8 |
| First-ever payment flow bugs | Slip past 15 Dec | Test-mode run Wed 9 leaves 5 working days to fix |
| Fewer verified listings than floor | Launch looks empty | Hold the floor; do not add placeholders |
| Paystack fund-flow approval | A live charge on an unapproved marketplace model can freeze the account | You called it a non-blocker; confirm you hold Paystack's written approval before the Tue 15 charge |
| RayProp goes live mid-launch | Hard-coded `sandbox` checks (about 12 files) reject live responses; partner stays are request-only, not payable | Not changed now (founder decision). Set a switch date; do it after 15 Dec unless it is ready and tested before the Mon 14 freeze |
| Pending migrations (Wayfinder, overlap) | Behaviour differs from repo | Decide Tue 8: apply with approval, or keep gated |
