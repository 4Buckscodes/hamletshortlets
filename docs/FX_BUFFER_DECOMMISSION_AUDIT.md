# FX buffer decommissioning — final audit report

**Date:** 19 December 2026 · **Branch:** `claude/sleepy-fermi-ixbr4g` · **Decision record:** `docs/adr/0001-retire-fx-buffer.md`  
**Status:** Implemented and verified locally. **Not merged, not deployed, migration not applied to production.** Items needing credentials, approval or access I did not have are listed in §9 and are *not* claimed as done.

## 1. What the mechanism was
`INTERNATIONAL_CURRENCY_BUFFER_RATE = 0.10` (TypeScript) / `currency_exchange_rates.buffer_rate = 0.10` (database), rules version `v2_20pct_markup_10pct_fx_buffer`.

| Layer | Behaviour under v2 |
|---|---|
| Display | USD/GBP/EUR = `(NGN total ÷ rate) × 1.10`, labelled "incl. 10% FX buffer" |
| **Charge** | `settlement_total_ngn = guest_total + 10% × guest_total`; `paystack-initialize` sent that to Paystack as an **NGN** charge. The buffer changed what guests actually paid, not only what they saw. |
| Database | Computed in `enforce_booking_request_integrity` (insert trigger) and `refresh_booking_fx_quote`; stored in `international_buffer_{rate,amount,ngn_equiv}` |
| Webhook | `confirm_booking_payment_webhook` expected `settlement_total_ngn` and wrote an `international_buffer` ledger line |
| Admin | Referrals page "International FX Rates & 10% Buffer Configuration"; ledger label "10% FX buffer"; manual ledger adjustments accepted the type |
| Copy | FAQ, fees, legal, foreign-card page, how-it-works, blog, e-mail template, assistant answer, `llms.txt`, `llms-full.txt` |

Indirect forms searched for and **not found**: no `× 1.1`/`× 1.10`/`1 + 0.1` style multipliers, no fee/margin/padding/protection constants, no environment variables or deployment settings (`.env.example`, `vercel.json`, `next.config.ts`, `package.json` contain none), no hidden fallback rates other than the display defaults noted in §8.

## 2. Resulting architecture
See `docs/PRICING_AND_PAYMENT_CONTRACT.md` (rewritten). In short: NGN pricing; USD/GBP/EUR display-only (`NGN ÷ rate`, no uplift); Paystack charged `guest_total` in NGN; webhook expects exactly `guest_total`; HAMLET revenue only from the 20% pool; rules version `v3_20pct_guest_fee_no_fx_markup`.

## 3. Files
- **Inspected:** all 849 tracked files were searched (term, identifier, numeric-multiplier and configuration searches). About 70 were read in full or at the relevant section (pricing, currency, store, types, Paystack functions, notifications, fx refresh, migrations and DB function bodies, public pages, admin pages, AI routes, docs).
- **Modified (52):** `src/lib/{pricing,currency,types,store,seed,next-supabase,payoutGovernance,blogPosts}`; pages/components `app/{faqs,fees,foreign-card-payment,how-it-works,legal}`, `app/llms*.txt`, `HoratioDrawer`, `PropertyCard`, `SiteShell`, `legacy-pages/{Account,PropertyDetail,Faqs,Legal,admin/Bookings,admin/Ledger,admin/Referrals,partner/BookingReview}`; `supabase/functions/{paystack-initialize/{handler,index},booking-notifications/templates}`; 11 test files; 13 documents (`MVP_SPECIFICATION`, `README`, `PRODUCT`, `NEXTJS_MOBILE_FIRST_REBUILD`, `docs/{PRICING_AND_PAYMENT_CONTRACT (rewritten),HYBRID_COMMERCIAL_MODEL,COMMERCIAL_MODEL_RECONCILIATION,RELEASE_READINESS,DATABASE_RELEASE_CHECKLIST,DEPLOYMENT_AND_ROLLBACK,OPERATIONAL_REHEARSAL_CHECKLIST,PAYSTACK_CONNECTION_CHECKLIST}`, `docs/production-readiness/BRANCH_REGRESSION_REPORT`).
- **Added (6):** `supabase/migrations/20261219140000_retire_fx_buffer.sql`; tests `src/lib/fxBufferRetired.test.ts`, `supabase/tests/fx_buffer_retirement.test.ts`; docs `docs/adr/0001-retire-fx-buffer.md`, `docs/AI_AND_LLM_INSTRUCTIONS.md`, `docs/archive/README.md`, and this report.
- **Moved to `docs/archive/` as superseded (2):** `CODE_CHANGES.md` (marked with a superseded banner) and `hamlet-all-code-changes-pr1-to-pr21.patch`. They were the only copies of the old implementation narrative/diff; nothing references them.
- **Deleted:** no file was deleted. Code deleted inside files: `INTERNATIONAL_CURRENCY_BUFFER_RATE`, `bufferRate`, `convertDomesticStayTo{Usd,Gbp,Eur}`, `applyInternationalBuffer`, `formatUnbufferedMoney`, all `internationalBuffer*` fields and UI rows, the buffer ledger entry in client demo state, the webhook's buffer ledger insert, buffer reads/writes in four SQL functions, `buffer_rate` in the rate table and its loaders.

## 4. Database objects reviewed
Read-only against production project `jopnnevqnwrpldrojmdu` (aggregates only, no row data) on 19 Dec 2026: rates USD/GBP/EUR each had `buffer_rate = 0.10`; **0** in-flight bookings carried a buffer; **0** `international_buffer` ledger rows; **1** historical cancelled GBP booking carries a buffer (left untouched). Seven functions reference buffer terms: `enforce_booking_request_integrity`, `refresh_booking_fx_quote`, `confirm_booking_payment_webhook`, `enqueue_booking_event_notifications`, `upsert_exchange_rate_config`, `apply_fx_rate_refresh`, `record_ledger_adjustment`.

Migration `20261219140000_retire_fx_buffer.sql`: redefines the six functions (bodies generated from the deployed definitions, each edit asserted to match exactly once); removes the manual `international_buffer` ledger type; drops `currency_exchange_rates.buffer_rate`; rebases only unpaid bookings; sets the new default rules version; comments the legacy columns `HISTORICAL ONLY`. It does **not** touch confirmed, cancelled or completed bookings, `booking_payment_records`, `admin_audit_log`, or any amount. Triggers, stored procedures other than those listed, cron jobs (`hamlet-fx-rates-refresh` still refreshes display rates), RLS and grants: no change needed.

## 5. AI systems reviewed
See `docs/AI_AND_LLM_INSTRUCTIONS.md`. Carried the instruction and fixed: Horatio assistant drawer, `llms.txt`, `llms-full.txt`. Reviewed, nothing to change: Horatio listing-draft LLM prompt (Groq), `llms.md`, `llms-full.md`, `llms-stays.txt`, the Impeccable/GSAP/shadcn agent and skill files. No `CLAUDE.md`/`AGENTS.md` exists.

## 6. Documentation
Existing documents that describe pricing, payments or currency were corrected, and the central contract was rewritten. This is not a rewrite of every document: the repository has no BRD, standalone API reference, standalone database-schema document or developer-onboarding guide, and I did not invent them. Mapping of the requested set:

| Requested | Repository reality | Outcome |
|---|---|---|
| PRD | `PRODUCT.md` | Updated |
| BRD | none | — |
| MVP specification | `MVP_SPECIFICATION.md` | v1.3, five passages rewritten |
| Product/technical architecture, system design | `NEXTJS_MOBILE_FIRST_REBUILD.md`, deployment docs | Updated |
| DB architecture/schema | migrations + `DATABASE_RELEASE_CHECKLIST.md` | Checklist fixed (its SQL selected the dropped column); legacy columns commented in DB |
| API documentation | none standalone | Behaviour of `paystack-initialize`/webhook documented in the contract §6 |
| Payment, Paystack, currency, booking lifecycle, commission/revenue, reconciliation, testing | contract, `PAYSTACK_CONNECTION_CHECKLIST`, `HYBRID_COMMERCIAL_MODEL`, `COMMERCIAL_MODEL_RECONCILIATION`, `RELEASE_READINESS`, `OPERATIONAL_REHEARSAL_CHECKLIST` | Rewritten/updated |
| Deployment, environment | `DEPLOYMENT_AND_ROLLBACK.md`, `.env.example` | Point-in-time claim annotated; no FX variable existed |
| Partner/owner/guest/admin docs | `PARTNER_NETWORK_REGISTRATION`, `OWNER_COMMERCIAL_AND_STORAGE_ARCHITECTURE`, public pages | Inspected; guest and admin UI copy rewritten |
| Security | `docs/security-audit/AUDIT_REGISTER.md` | Inspected; accurate, unchanged |
| ADR | none | `docs/adr/0001-retire-fx-buffer.md` added |
| AI/LLM docs | none | `docs/AI_AND_LLM_INSTRUCTIONS.md` added |
| README | `README.md` | Updated |
| Historical logs | `CODE_CHANGES.md`, `.patch` | Archived, marked superseded |

Dated point-in-time reports (`BRANCH_REGRESSION_REPORT`, `MIGRATION_RECONCILIATION`, the checked item in `DEPLOYMENT_AND_ROLLBACK`) record what was true when written; they are annotated, not rewritten.

## 7. Verification (all run in this container)
| Check | Result |
|---|---|
| Baseline before changes | 106 files / 751 tests pass; lint and `tsc` clean |
| `eslint .` | clean |
| `tsc --noEmit` and `tsc -b` | clean |
| `vitest run` (unit + PGlite DB + edge-function handler tests) | **108 files / 780 tests pass** |
| New DB regression suite `fx_buffer_retirement` | 8/8 — display = NGN ÷ rate for NGN/USD/GBP; charge = guest total; client-supplied legacy values discarded; refresh keeps NGN unchanged; webhook confirms at exactly `guest_total` and writes no FX line; 1-naira under-payment flagged; no `buffer_rate` column; manual buffer ledger type rejected; no function reads a buffer; unpaid legacy rows rebased while confirmed/cancelled history stays byte-identical |
| New static guard `fxBufferRetired` | 20/20 — behavioural invariants plus repo scan across app, src, edge functions, scripts, e2e, tests, docs |
| Paystack initialize handler | charges exactly `guest_total × 100` kobo for a USD-quoted booking |
| Migration validation | All 74+ migrations including the new one run end-to-end on PGlite |
| `npm run build` (Next.js production) | passes |
| Playwright E2E (3 projects) | 78/78 pass, using the container's pre-installed Chromium via a config kept outside the repo (the repo-pinned browser build isn't installed here) |
| Secret scan of added lines | nothing found |

Not run: `supabase test db` (pgTAP, needs Docker/Supabase CLI stack), a rehearsal on a Postgres 17 copy of production, GitHub CI (no PR opened), live Paystack test-mode transactions.

## 8. Remaining references and known limitations
**Intentional historical residue (documented, guarded by test):**
- `bookings.international_buffer_{rate,amount,ngn_equiv}` columns and the `international_buffer` value in the booking-ledger CHECK constraints — required so historical rows remain valid and auditable. New rows hold 0; nothing reads them.
- `LedgerType` union and the "Legacy FX line (historical)" label in the admin ledger, so existing rows render.
- The superseded version label `v2_20pct_markup_10pct_fx_buffer` in docs, in historical bookings, and in old migrations (old migrations are deliberately not rewritten).
- The historical migrations, `supabase/rollbacks/`, `supabase/operations/proposals/`, `docs/archive/`.

**Decisions that deserve your review:**
1. **Display-rate fallback (resolved for guest pages 2026-12-23: they show naira when there is no real rate).** `buildDefaultExchangeRates()` still supplies fixed `1600` NGN/USD and `2000` NGN/GBP for the client when Supabase is unreachable. They affect only a non-binding display estimate, but they are hard-coded rates; the better design is a "rate unavailable, showing naira" state. Left as-is because replacing it is a separate UX change.
2. **30-minute display-quote expiry still blocks checkout** (`quote_expired`). With the buffer gone the NGN amount no longer depends on the rate, so this friction could be removed; I kept existing behaviour and tests rather than change booking flow unasked.
3. **`settlement_total_ngn` retained** as an audit snapshot equal to `guest_total` (many readers, historical meaning).
4. **International guests now pay about 9% less than before for the same listing** (the removed buffer). That is the intended effect, but it is a revenue-visible change: confirm with finance that no revenue forecast assumed it.

## 9. External dependencies and approvals still required (not done)
1. **Apply the migration to production** (`20261219140000_retire_fx_buffer.sql`) before deploying the application and edge functions. I did not run it: it is a production schema change needing your approval, and it drops a column and redefines payment functions. Suggested: apply to a Supabase branch first, run the verification SQL in `docs/DATABASE_RELEASE_CHECKLIST.md` step 4, then production.
2. **Redeploy edge functions** `paystack-initialize` and `booking-notifications` (and the Next.js app) after the migration.
3. **In-flight Paystack sessions.** Any session initialised before the migration under the old amount will arrive as an over-payment; the webhook records the variance and operations should refund the difference. Production had no unpaid bookings carrying a buffer on 19 Dec 2026, so the exposure is limited to sessions started between that check and deployment.
4. **Paystack account:** obtain written confirmation of which currencies, payment channels and settlement/conversion behaviour the HAMLET merchant account supports before marketing any foreign-card route beyond the cautious current wording. Nothing in this change enables or assumes multi-currency charging.
5. **Hosting secrets/environment:** I could not read Vercel or Supabase secret stores. The repository defines no buffer variable, but confirm no stray `FX_*`/buffer variable exists in Vercel or Supabase function secrets (`EXCHANGERATE_API_KEY` is the rate-provider key and stays).
6. **External AI/automation and published material:** the `hamlet-video` skill and any rendered videos, social posts, partner decks, sent e-mails, support-tool macros or external AI knowledge bases that mention the buffer (see `docs/AI_AND_LLM_INSTRUCTIONS.md`).
7. **Review and merge:** open a PR for human review; CI has not run remotely.
