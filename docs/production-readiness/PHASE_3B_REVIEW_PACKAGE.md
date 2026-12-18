# Phase 3B payout-integrity review package

**Package date:** 2026-10-23 (UTC)<br>
**Working branch:** `arena/3c14da5f-hamletshortlets` (active)<br>
**Base commit:** `1a53dfc83b5027c8b03112d6102c97688057f0f8`<br>
**Target production project:** HAMLET Supabase (`jopnnevqnwrpldrojmdu`)<br>
**Review status:** **PENDING — no independent reviewer is appointed.** The user directed that this gate remain blocked; no reviewer is assigned here and no review is marked complete.<br>
**Production status:** **NOT SIGNED OFF — NO-GO.** This package is for review only, not authorization to apply, merge, or deploy.

## 1. Reviewer brief

Phase 3B proposes core payout hardening against the schema currently recorded in production, while keeping the optional owner-agent payout extension separate. The package contains the exact candidate SQL, local test sources, governance helper, production-readiness evidence, and the relevant owner-agent dependency migrations for context. SHA-256 values below identify the exact workspace file bytes at package preparation time.

There is **one core SQL migration**. The core guarded proposal at the retained `payout_integrity_phase3a.sql` path embeds that migration and checks production-baseline preconditions before replacement. The owner-agent extension is a separate guarded SQL proposal; it does not create its required owner-agent schema. The three owner-agent dependency migrations listed in the manifest are **context only, not part of the core release scope** and are absent from the recorded production baseline.

The current worktree is broad and uncommitted (69 tracked files modified, plus untracked files). File hashes make the named package inputs verifiable; they do not define or approve a complete release commit. Review the full candidate diff and obtain an exact reviewed commit/PR before any release action.

## 2. Exact candidate and evidence files

SHA-256 is over each file's raw bytes. Recompute all hashes if a file changes. The companion ZIP at `docs/production-readiness/PHASE_3B_REVIEW_BUNDLE.zip` carries the exact files under their repository-relative paths and includes a `SHA256SUMS.txt` manifest.

| Role | Workspace path | SHA-256 |
|---|---|---|
| Core Phase 3B migration | `supabase/migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql` | `76056634930f43cc3528ff8363b5b6ae279a9b331915e822dfd575395caada2d` |
| Guarded core production proposal; embeds the core migration | `supabase/operations/proposals/payout_integrity_phase3a.sql` | `721b636a14d279649bdd7280e98f2142bde815363a06a278b7dfc019030e5175` |
| Separate owner-agent extension proposal; do not combine with core approval | `supabase/operations/proposals/payout_integrity_owner_agent_extension_phase3b.sql` | `6221da7333bc8f4804ba2f55454ade5bcfc618069a5f1f316a0871fd333956cd` |
| Phase 3B PGlite behavioral tests | `supabase/tests/payout_integrity.test.ts` | `eaf07f49c5ab8547a9afc4ba78671d39f272a896f070c23f741c344707f33add` |
| Test database bootstrap/core-only fixture | `supabase/tests/helpers/testDb.ts` | `4e42b39f5d4e15f430d19ed2f01becf6d918f3e374323de77d6a12a312d9f28c` |
| Test database initialization/cleanup tests | `supabase/tests/helpers/testDb.test.ts` | `0a1f44b30b13ac6fd131fb71612c7bf60c451acafefd9c8c4a1cb113265880cb` |
| Client payout governance rules | `src/lib/payoutGovernance.ts` | `495e1182d1c0538c4da095d04b1c21e7ee560f941ee12ef0c2a042e8dcf33d28` |
| Client payout governance tests | `src/lib/payoutGovernance.test.ts` | `5799381be00d33edf093988cd4e3dc6cecfab61bfa6854e4349b17cb0170410f` |
| Production/repository migration reconciliation | `docs/production-readiness/MIGRATION_RECONCILIATION.md` | `3e8e0005f0ebb9fc659ca02aef3ef49008eca0ea17ad58a3838d78a87e8e6554` |
| Change approval register; all rows blocked | `docs/production-readiness/PRODUCTION_CHANGE_APPROVAL_REGISTER.md` | `2a96776c7b8a7f0104db105ab4e81ee27e0d9eea6eafb0759fdc8b30e2c96127` |
| Phase 3B completion / validation report | `docs/production-readiness/PHASE_3B_COMPLETION_REPORT.md` | `dbf9a3cfed653473e6b98c02d18b7e2cc569be1b3b8fb896882a05202c473c77` |
| Audit register, including P-06 | `docs/security-audit/AUDIT_REGISTER.md` | `11d3d36d0f1880841d5bc1c8f4541a4fe163c35cb641e0fce1743fa870f8906a` |
| Proposal narrative and operational constraints | `docs/production-change-proposals/PHASE_3A_PAYOUT_INTEGRITY.md` | `e3f8bc930c03c1fcd256e75813946004aeba87b12ba5ebc7c889c98cbd1ac028` |

### Owner-agent dependency migrations (context only; not approved for production)

| Dependency file | SHA-256 | Relevance |
|---|---|---|
| `supabase/migrations/20261130140000_owner_agent_deal_offers.sql` | `0743b86cc0172447653c4c9ae54613815607ae4f5c26071f290f8391c9a9adb2` | Offer/agreement table and workflow. |
| `supabase/migrations/20261130143000_hybrid_booking_commercial_snapshot.sql` | `b16312c23b43be18930fc3ecfdefbbe65f89d5ca793678db4dd1cb5ef67f1977` | Booking-time commercial snapshot and ledger integration. |
| `supabase/migrations/20261130210000_restore_owner_agent_deal_offer_api_grants.sql` | `2c838bb24ae46766c61d514d3084063b33f657e4399cf6bc7559aa1715292898` | API grants for the optional offer workflow. |

The recorded production baseline lacks the offer relation, booking snapshot columns, and `owner_agent_deal_commission` ledger type. Do not apply these dependency migrations as part of the core payout change.

## 3. SQL function inventory and intended behavior

### Core migration

1. **`public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) returns uuid`**
   - Requires a non-null actor, `public.has_role('admin')`, and `public.is_account_active()`.
   - Rejects the core beneficiary-backed commission types; does not accept or infer a beneficiary.
   - Restricts ledger types/statuses, non-negative amount, and minimum description length; records the adjustment and an `admin_audit_log` row.
   - Revokes `PUBLIC`/`anon` execution and grants `authenticated`. The existing `service_role` grant is preserved by the guarded contract; runtime authorization still requires an active admin.

2. **`public.update_payout_status(uuid, text, text) returns void`**
   - Requires an active admin and an allowed payout status.
   - Locates the ledger row, then locks the parent booking, locks a referral-reward row when applicable, then locks the payout row; it rechecks the previewed booking/type/beneficiary after locking.
   - Limits payout to the five production-established core types unless a private extension hook explicitly recognizes an extension type.
   - Approval/payment requires a completed booking and positive amount. Owner settlement rows must not carry a partner beneficiary. Commission rows require a beneficiary, identity verification, active eligibility, and type-specific attribution validation.
   - `paid` is terminal through this RPC; `paid → paid` returns idempotently. The function updates the ledger/referral state and writes an admin audit entry for non-idempotent transitions.
   - Revokes `PUBLIC`/`anon` execution and grants `authenticated`, while preserving the observed `service_role` path. Runtime authorization remains active-admin-only.

3. **Private core extension hooks**
   - `public.is_payout_extension_type(text) returns boolean` defaults to `false`.
   - `public.assert_payout_extension_attribution(text, uuid, integer) returns void` defaults to raising an exception.
   - Both are `SECURITY DEFINER`, use `search_path = ''`, and revoke API-role execution; only the function owner can call them through the core updater.

### Guarded core proposal

`supabase/operations/proposals/payout_integrity_phase3a.sql` is proposal SQL, not a routine production migration command. It opens a transaction, checks the recorded function fingerprints, owner, `SECURITY DEFINER`, pinned search path, grants, required relations/columns/types, validated payout/type constraints, beneficiary FK, and helper signatures; it refuses to run if either extension hook already exists. It embeds the core migration and checks postconditions for security settings, guards, default-deny hooks, and booking → referral reward → ledger lock order before commit.

The embedded copy is tested with `proposal.includes(migration.trim())`. A changed production fingerprint or missing/changed precondition must stop the operation for reconciliation; do not weaken the wrapper to force application.

### Separate owner-agent extension proposal

`supabase/operations/proposals/payout_integrity_owner_agent_extension_phase3b.sql` changes only the two private hooks. It first checks the core updater, active-admin/identity helpers, owner-agent relations and exact columns/types, foreign keys, validated constraints, indexes, enabled triggers, and supporting function security settings. The type hook recognizes only `owner_agent_deal_commission`; the attribution hook validates the booking-time snapshot, agent beneficiary, accepted offer, property, acceptance timestamp, commission terms and calculated amount, and takes a key-share lock on the offer. The proposal does not create missing schema, ledger types, or triggers. It must receive separate scope, review, rehearsal, and approval.

## 4. Security implications for review

### Intended protections

- `SECURITY DEFINER` routines pin `search_path` to the empty string and use schema-qualified references.
- Runtime checks require an authenticated active administrator. `anon`/`PUBLIC` execution is removed from the two public RPCs; the existing service-role grant is preserved rather than broadened.
- Beneficiary-backed commissions cannot be manually fabricated through `record_ledger_adjustment` and payout approval binds the line to its recorded earning attribution and identity status.
- Paid-terminal behavior and booking-first serialization are enforced in the core updater. Extension hooks are private and default-deny until separately replaced.
- The core migration does not add owner-agent dependencies and does not update existing ledger rows.

### Security boundaries and review questions

- Paid-terminal behavior is guaranteed only through `update_payout_status`; it does not make direct privileged SQL or every other authorized payout-status writer immutable. Inventory and review all functions, triggers, service-role paths, and other direct writers.
- Review lock ordering against booking completion, cancellation, payment confirmation, refund/reversal, referral reward triggers, and identity hold/release routines. PGlite `Promise.allSettled` coverage is not a real independent-session PostgreSQL race test.
- Validate that the authenticated and service-role grants are exactly appropriate for all actual callers, and that active-admin helpers and identity-verification semantics match current production behavior.
- The application intentionally retains owner-agent payout visibility/type recognition while the core database denies that type until the extension is installed. Review expected UI errors and deployment ordering; do not interpret the client allowlist as server authorization.
- The core proposal's function fingerprints are drift guards, not proofs of semantic equivalence. Review complete `pg_get_functiondef` output, owners, `proconfig`, ACLs, dependencies, constraints, triggers, and the exact candidate source.

## 5. Production compatibility analysis (read-only baseline)

Evidence in `MIGRATION_RECONCILIATION.md` and the proposal narrative records the following 2026-10-23 read-only observations:

| Production item | Recorded observation | Compatibility relevance |
|---|---|---|
| `update_payout_status(uuid,text,text)` | Normalized source fingerprint `8b2241e10d59d63b3b3a20c367c07ce1`; owner `postgres`; `SECURITY DEFINER`; empty pinned search path; `postgres`, `authenticated`, and `service_role` execution; no `anon` execution. | Exact fingerprint/security/grant precondition in core wrapper. The production function lacks the proposed full payable-type, booking-completion, attribution and paid-terminal rules. |
| `record_ledger_adjustment(text,text,integer,text,text,text,integer,text)` | Normalized source fingerprint `c55278f07c52d3cb651cc8ad7766fc88`; owner `postgres`; `SECURITY DEFINER`; empty pinned search path; authenticated/service-role execution; no beneficiary parameter. | Exact fingerprint/security/grant precondition in core wrapper. |
| Core ledger schema | Five core payout types exist; `owner_agent_deal_commission` does not. The beneficiary column is nullable `uuid` with validated FK to `profiles(id)` and `ON DELETE SET NULL`. The payout-status family includes `not_applicable`, `pending`, `approved`, `paid`, `reversed`, and `withheld`. Required core column types are documented. | Core migration is intended to fit this schema without requiring owner-agent tables, snapshot columns or type. |
| Owner-agent dependencies | Offer relation, snapshot columns, owner-agent indexes and ledger type are absent in the recorded production catalog. | Extension cannot be installed on the recorded baseline. |
| Migration history | 63 production migration rows vs 74 local migration files; version/timestamp drift exists and full checksum/source equivalence is not established. | No `db push`, history repair, or equivalence inference is authorized. |
| Supabase rehearsal capacity | Production project showed only default `main`; `hamlet-dev` is inactive. The user chose not to provision or restore a rehearsal environment. | No production-shaped disposable Supabase rehearsal or real-session test has occurred. |

This is a selected catalog baseline, not a complete production schema dump; reconfirm before any future change window. No production function was invoked as part of this review package.

## 6. Local test/build evidence and limits

| Evidence | Result |
|---|---|
| Focused Phase 3B tests | `npx vitest run supabase/tests/payout_integrity.test.ts src/lib/payoutGovernance.test.ts --reporter=dot` — **2 files, 13 tests passed**. |
| Full suite | `npm test -- --reporter=dot` — **99 files, 704 tests passed**. |
| Lint / TypeScript | `npm run lint` and `npx tsc --noEmit` — passed. |
| Production build | `npm run build` — passed with Next.js 15.5.29; all 85 static pages generated. Non-blocking ESLint warning: Next.js plugin was not detected in the existing ESLint configuration. |
| Core-only schema | PGlite fixture excludes the three owner-agent offer/snapshot/API-grant migrations and confirms core hardening works with the owner-agent relation, snapshot columns, and type absent. |
| Optional extension | PGlite exercises the extension against the full local owner-agent schema, and checks snapshot/beneficiary/amount constraints. Not a Supabase rehearsal. |
| Production wrapper | Local test confirms it aborts on local fingerprint drift and does not replace that local function body. It was not run against production or a disposable Supabase DB. |

PGlite is not production PostgreSQL. These results do not validate independent transaction scheduling, Supabase/PostgREST/Storage behavior, a disposable production-shaped schema, backup/restore, or the full migration ledger.

## 7. Unresolved risks and required decisions

1. **Independent review is unassigned.** The user directed that no reviewer be invented or assigned; the gate remains blocked until a reviewer other than the implementation author completes and signs the review.
2. **No disposable rehearsal environment.** User chose to wait; do not create a Supabase branch, restore `hamlet-dev`, or otherwise provision a database without explicit approval.
3. **No clean reviewed release SHA.** The worktree includes broad changes outside the payout proposal. A reviewer must see the exact complete diff/PR intended for release.
4. **No real multi-session race test.** Verify payout versus completion/cancellation/refund/payment and referral reversal behavior on isolated PostgreSQL sessions, including deadlocks, lock waits and retries.
5. **Direct status writers are not globally closed.** Find all payout and referral status mutation paths and test their interaction with the new updater.
6. **Production schema/history reconciliation remains incomplete.** Selected fingerprints and column checks do not replace full source/catalog/ACL reconciliation or a fresh pre-change snapshot.
7. **Historical data is not repaired.** The candidate performs no backfill. Beneficiary attribution and existing payout/referral statuses have not been exhaustively audited or reconciled by this change.
8. **Rollback evidence is absent.** The production fingerprints are preconditions, not a backup or rollback artifact. No Phase 3B rollback SQL is checked in.
9. **No named product/finance/database/security approvals, change window, monitoring plan, or deployment approval are recorded.** All 11 rows in the approval register remain blocked.

## 8. Required rollback preparation (not executed)

Before any approved production application, the change owner and database reviewer must prepare and rehearse an exact rollback artifact; do not improvise one during an incident.

1. Capture and securely retain the exact pre-change `pg_get_functiondef` for both core RPCs; owners; `prosecdef`; `proconfig`; `proacl`/effective grants; comments; extension-hook state; relevant constraints and catalog evidence. Record a fresh baseline immediately before the change.
2. Complete a tested backup/restore rehearsal and record the production change window, monitoring thresholds, expected lock behavior, operator roles and verification queries.
3. Apply only the approved guarded core proposal as one transaction. If a precondition fails or the transaction errors, stop; do not bypass the guard. The SQL transaction can roll back before commit.
4. If a committed change must be reversed, restore the exact captured definitions, ownership, security settings, comments and grants for both RPCs; remove newly created default-deny hooks only after confirming no extension depends on them. Verify the catalog and API role behavior against the captured baseline.
5. The migration itself changes functions, grants/comments, and creates private hooks; it does not rewrite ledger rows. However, any payout/referral data writes made while the candidate is active must be reconciled separately. Never reverse financial rows automatically as part of a function rollback.
6. If the owner-agent extension is ever installed later, treat its rollback as a separate approved change: capture and restore the pre-extension hook definitions/ACLs and reconcile any extension payouts before removing capability.

## 9. Independent reviewer sign-off template

- Reviewer name / role: **Not appointed**
- Review date: —
- Exact candidate commit / PR SHA: —
- Verdict: **Pending — do not mark complete**
- Findings and severity: —
- Blocking remediation and retest evidence: —
- Approval scope (core only / extension separately): —

**Current decision:** reviewer-ready materials prepared; independent review, Supabase rehearsal, named approvals, merge, production changes, and deployment remain blocked. No database was provisioned/restored or modified for this package.
