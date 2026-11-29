# Agent Desk

HAMLET's operations agents. They watch the platform, find what needs a person, and put it in one queue at **/admin/agents**. They never approve a listing, move money, change a booking or message a guest. An administrator decides, then does the work in the existing admin screens, so every action keeps its current permissions and audit trail.

## The agents

| Agent | Looks at | Flags | Runs |
|---|---|---|---|
| **Listing verifier** | Listings waiting for review | Missing evidence (ownership, identity, authority, inspection), copied photos, duplicate addresses, price outliers vs the area, too few photos, capacity that does not fit the bedrooms. Recommends: ready for review, request correction, or hold. | hourly |
| **Booking watchdog** | Live bookings | Partner not answering a request (3h / 12h / 24h), an extension request nobody decided, a payment window that passed but did not expire, stays that ended but were not completed, stale disputes and refunds. | every 15 min |
| **Settlement reconciler** | Paid bookings and the ledger | Anything that breaks the pricing contract: fee is not 20% of the owner rate, allocations (10% agent, 2.5% referrer, 2.5% reserve, 5% or 7.5% HAMLET) that do not add up to the fee, ledger lines missing or wrong, under-payments, payouts approved on refunded bookings, refunds above what was paid. Plain integer maths, no AI. | hourly |
| **Partner coach** | Partners and their listings | Corrections nobody resubmitted, live listings with no requests in 45 days (with concrete tips), partners with several unanswered requests. | hourly |
| **Issue triage** | Open support issues | Labels the type (safety, access, money, cleanliness, ...), raises severity (safety is critical; a guest arriving within a day is at least high), suggests the first response, and drafts a guest reply when an AI key is configured. | every 15 min |
| **Daily brief** | Everything above | A short summary of what is open, the top five items, and which agents have stopped running. | daily, 07:00 Lagos |

Guests also get **Horatio, the concierge** (below). It answers questions from real listings; it is not part of the admin queue.

## How they work together

```
                 ┌────────────────────┐
 listings ──────▶│ Listing verifier   │──┐
 bookings ──────▶│ Booking watchdog   │──┤
 payments ──────▶│ Settlement recon.  │──┼──▶ agent_suggestions ──▶ /admin/agents ──▶ you decide
 partners ──────▶│ Partner coach      │──┤         (one queue,        (approve / done /
 issues ────────▶│ Issue triage       │──┘          deduplicated)      dismiss + reason)
                 └────────────────────┘                │
                                                       ├──▶ Daily brief (reads the queue + agent health)
                                                       └──▶ critical findings ──▶ existing ops email alert
```

- **One queue.** Every agent writes to the same table, so you review one list sorted by severity, not five tools.
- **No repeats.** Each finding has a stable key. Running again refreshes it instead of adding a copy. If you dismiss it, it stays dismissed unless the situation gets **worse** (higher severity).
- **They clear themselves.** When the partner answers or the payment lands, the finding is closed on the next run.
- **Hand-offs.** A listing sent back for correction by the verifier is picked up by the partner coach if nobody fixes it. A booking the watchdog flags as disputed is where issue triage and the reconciler both look from their own angle.
- **Critical findings reach you.** A new critical finding also creates an operations alert, so it goes out through the existing communications email.
- **Accountable.** Every decision is written to the audit log (`/admin/audit`).
- **They keep each other honest.** The daily brief reports any agent that has not had a successful run in six hours.

## How to use it

1. Open **Admin → Agent Desk**. The cards at the top show each agent's last run; click one to filter.
2. Work **To review** from the top. Each item says what was found, the evidence, and a suggested next step.
3. **Open** takes you to the right admin screen. Do the work there.
4. Mark it **I'm on it** (in progress), **Done**, or **Not useful** (a reason is required, and it stops that finding coming back unless it gets worse).
5. Check **Already decided** if you need to look back.

A good rhythm: read the daily brief with your morning coffee, and keep the page open during working hours. Critical items also email the ops inbox.

## Guest concierge (Horatio)

`POST /api/horatio/concierge` backs the Horatio drawer for guests (partners and admins keep their built-in answers).

- Answers only from live listings and a short list of approved facts (verification, "pay nothing until the host accepts", the 2-hour payment window, fee and currency rules). If it does not know, it says so.
- Uses the public listings view, so owner rates are never in reach.
- Never promises availability, refunds or compensation. Questions about money, safety or disputes go straight to a person (hello@hamlet.rest) without calling the model.
- Property links are built from ids it was given; invented ids are dropped.
- If no AI key is set, the endpoint is rate limited or offline, the drawer falls back to its previous built-in answers.
- Rate limit is 12 questions a minute per IP. It resets on a cold start; it is a cost guard, not a security control.

## Turning it on

Code is in place; nothing runs until you deploy it.

1. **Apply the migration** `supabase/migrations/20261129090000_agent_desk.sql` to the right Supabase project (see `docs/DATABASE_RELEASE_CHECKLIST.md`).
2. **Deploy the Edge Function** `agents-run` (`supabase functions deploy agents-run`).
3. **Secrets** (Supabase Edge Function secrets, same ones the email dispatchers use): `HAMLET_INTERNAL_DISPATCH_SECRET`. Optional: `GROQ_API_KEY` and `GROQ_MODEL` for the reply drafts. The agents run fine without them.
4. **Schedule it:** run `supabase/operations/schedule-agents-cron.sql` in the production SQL editor (needs `pg_cron`, `pg_net` and the Vault secret from the email setup).
5. **Concierge:** set `GROQ_API_KEY` (and optionally `GROQ_MODEL`) in the Vercel project; it is already used by the listing assistant.
6. **First run, by hand:**
   ```bash
   curl -X POST "https://<project>.supabase.co/functions/v1/agents-run" \
     -H "x-hamlet-internal-secret: $HAMLET_INTERNAL_DISPATCH_SECRET" \
     -H "apikey: <publishable key>" -H "Content-Type: application/json" \
     -d '{"agents":["settlement-reconciler"]}'
   ```
   Then open /admin/agents. Start with the settlement reconciler and read what it reports before trusting the rest.

## Limits to know

- **Suggestions only.** There is no "apply" button on purpose. Moving money or changing a listing stays a deliberate admin action.
- **Thresholds are guesses.** The service levels (3h / 12h / 24h for partners, 45 days for coaching, 48h for disputes) are in `booking-watchdog.ts` and `partner-coach.ts`. Tune them after a week of real data.
- **The reconciler checks the maths, not the bank.** It compares bookings with the ledger. It does not call Paystack, so a payment missing from both would not be seen.
- **WhatsApp and automatic nudges to partners and guests are not built.** Today the watchdog tells *you*; you call the partner. The platform's existing payment reminders and expiry job are unchanged.
- **Not run against production.** All checks were verified with unit and database tests, not real data. Expect to tune after the first real run.

## Where the code is

- Agents: `supabase/functions/_shared/agents/` (each agent is a pure function, tested in `agents.test.ts`)
- Runner: `supabase/functions/agents-run/` (shared-secret protected, fails closed)
- Queue and permissions: `supabase/migrations/20261129090000_agent_desk.sql` (tested in `supabase/tests/agent_desk.test.ts`)
- Admin page: `app/admin/agents/page.tsx`
- Concierge: `app/api/horatio/concierge/route.ts`, `src/lib/horatioConcierge.ts`
