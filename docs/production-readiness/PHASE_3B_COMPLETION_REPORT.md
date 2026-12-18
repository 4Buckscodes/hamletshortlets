# Phase 3B payout-integrity completion report

**Evidence date:** 2026-10-23 (UTC)<br>
**Working branch:** `arena/3c14da5f-hamletshortlets` (active)<br>
**Base commit:** `1a53dfc83b5027c8b03112d6102c97688057f0f8`<br>
**Production project:** HAMLET Supabase (`jopnnevqnwrpldrojmdu`)<br>
**Disposition:** **LOCAL IMPLEMENTATION AND VALIDATION COMPLETE; PRODUCTION NOT SIGNED OFF (NO-GO).** This report records evidence and blockers; it is not an approval, change authorization, or deployment record.

## Executive result

The Phase 3B core payout candidate and separate owner-agent extension are present in the worktree. Focused and full local tests, lint, TypeScript checking, and a Next.js production build passed. The core-only PGlite fixture verifies that core hardening can run without the owner-agent offer/snapshot/type migrations; a separate local-schema test exercises the extension proposal.

These checks do **not** establish production readiness. There has been no independent review, disposable Supabase rehearsal, real PostgreSQL multi-session race test, named approval, production migration, production payout invocation, or deployment. The approval register remains **11 of 11 changes blocked / not approved**. The current worktree is broad and uncommitted (69 tracked files modified, plus untracked files), so it is not an exact reviewed release candidate.

## Candidate scope

- Core migration: `supabase/migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql`.
- Guarded, core-only production proposal: `supabase/operations/proposals/payout_integrity_phase3a.sql` (retained path; contains the Phase 3B core candidate and production-baseline preconditions).
- Separate owner-agent extension proposal: `supabase/operations/proposals/payout_integrity_owner_agent_extension_phase3b.sql`. It requires the complete owner-agent offer/agreement/snapshot/ledger-type dependency family and does not install that schema.
- Core-only PGlite fixture: `createCorePayoutTestDb()` excludes the three owner-agent offer, booking snapshot, and API-grant migrations.
- Client governance: `src/lib/payoutGovernance.ts` distinguishes the five core payout types from the retained owner-agent extension type.

The core candidate preserves the production-established RPC signatures and five payout types: `accommodation_revenue`, `mandatory_charges`, `partner_commission`, `closing_agent_commission`, and `referral_reward`. Its extension hooks default-deny non-core types. The owner-agent payout extension remains separate and unavailable until its dependencies and proposal receive their own review and approval.

## Local validation evidence

| Check | Result |
|---|---|
| Focused Phase 3B tests | `npx vitest run supabase/tests/payout_integrity.test.ts src/lib/payoutGovernance.test.ts --reporter=dot` — **2 files, 13 tests passed**. Covers core payout behavior, active/suspended admin checks, attribution and identity gates, paid-terminal behavior, the local extension path, and the guarded-wrapper failure case. |
| Full test suite | `npm test -- --reporter=dot` — **99 files, 704 tests passed**. |
| Lint | `npm run lint` — passed. |
| TypeScript | `npx tsc --noEmit` — passed. |
| Production build | `npm run build` — exited 0 with Next.js **15.5.29**; compilation and type/lint validation succeeded and all **85** static pages were generated. Non-blocking warning: the Next.js ESLint plugin was not detected in the existing ESLint configuration. |

### Limits of these checks

- The payout/completion race test uses PGlite and `Promise.allSettled`; it does not create independent PostgreSQL sessions or prove production lock behavior.
- The guarded core proposal was exercised locally only to confirm it fails closed when the local function body differs from the recorded production fingerprint. It has not been run against production or a production-shaped disposable Supabase database.
- The owner-agent extension proposal was exercised against the full local PGlite offer/snapshot schema. That is not evidence that the production dependency family exists or that a Supabase rehearsal passes.
- Local green checks are not independent review, named approval, backup/restore evidence, or permission to apply a migration.

## Read-only production baseline and environment

The production catalog and migration history were queried read-only. The recorded core RPC baselines are:

| RPC | Recorded body fingerprint | Relevant observed contract |
|---|---|---|
| `update_payout_status(uuid,text,text)` | `8b2241e10d59d63b3b3a20c367c07ce1` | Owner `postgres`; `SECURITY DEFINER`; pinned empty `search_path`; authenticated and `service_role` EXECUTE, no `anon` execution. |
| `record_ledger_adjustment(text,text,integer,text,text,text,integer,text)` | `c55278f07c52d3cb651cc8ad7766fc88` | Owner `postgres`; `SECURITY DEFINER`; pinned empty `search_path`; authenticated and `service_role` execution, no beneficiary argument. |

The recorded production baseline has the five core ledger types and lacks `owner_agent_deal_offers`, owner-agent booking snapshot columns, and the `owner_agent_deal_commission` ledger type. The full migration-history/source reconciliation is incomplete: production has 63 recorded migration rows versus 74 local SQL migration files, with timestamp/version skew and no complete checksum equivalence proof. See [`MIGRATION_RECONCILIATION.md`](./MIGRATION_RECONCILIATION.md) for scope and caveats.

The Supabase branch inventory showed only the production project's default `main` branch. The separate `hamlet-dev` project is inactive and was not used. No disposable database branch/project was provisioned, and no Supabase rehearsal was performed.

## Independent review and approvals

**Independent review: NOT COMPLETED.** No independent reviewer or signed review is recorded. The user explicitly directed that the review gate remain blocked and that no reviewer be invented or assigned. Review by the implementation agent would not satisfy the independent-review gate. In addition, the worktree is not a clean, exact candidate SHA: the diff includes 69 tracked modified files and untracked files beyond the payout proposal.

**Rehearsal environment: NOT PROVISIONED.** The user chose to wait for an approved staging database. No Supabase branch was created and the inactive `hamlet-dev` project was not restored or used.

**Named approvals: NONE RECORDED.** The production change approval register remains a no-go register; all 11 entries are blocked/not approved. Product/Finance, Database, Security, and any applicable Platform/Vercel approval must be attached to the exact reviewed candidate before release consideration.

## Outstanding gates before any production action

1. Isolate the intended release scope into an exact candidate commit/PR; do not apply or deploy from the current broad worktree.
2. Obtain an independent A-to-Z SQL/security review of the core migration and wrapper, function ACLs, direct payout-status writers, lock order, data assumptions, and rollback plan.
3. Obtain an approved disposable Supabase environment with a sanitized production-shaped schema/data baseline. Rehearse the core proposal there, verify before/after catalog and PostgREST role behavior, and test retry/idempotence plus payout/completion/payment/refund races using real independent PostgreSQL sessions.
4. Capture current definitions, ownership, `proconfig`, ACLs, relevant data/catalog state, and a tested backup/restore and exact rollback procedure. Establish lock/deadlock monitoring, change window, and post-change verification.
5. Reconfirm the production baseline and resolve migration-history/catalog discrepancies immediately before any approved change. Do not use `supabase db push`, repair migration history, or infer equivalence from version names or fingerprints alone.
6. Obtain named Product/Finance, Database, and Security approvals for the exact change. Keep owner-agent schema/extension approval separate; its production prerequisites are absent.
7. Treat any frontend deployment as a separate decision against a clean, reviewed SHA. No deployment is authorized by this report.

## Change record

No production SQL, migration, payout RPC, ledger row, Edge Function, secret/configuration, Storage object, or Vercel deployment was changed or invoked for this Phase 3B validation. The only production observations recorded here were read-only. **Production readiness remains NOT SIGNED OFF.**
