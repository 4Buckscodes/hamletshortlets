# Production change proposal: Phase 3B — core payout integrity and isolated owner-agent extension

| | |
|---|---|
| Status | **PROPOSED — core and extension candidates are locally implemented and PGlite-tested; neither has been applied or deployed. No production action is authorized by this document.** |
| Audit finding | P-06 (medium): payout controls do not consistently bind commission lines to their earned beneficiary or make paid terminal |
| Branch | `arena/3c14da5f-hamletshortlets` (active) |
| Target | HAMLET Supabase project `jopnnevqnwrpldrojmdu`; no production change has been made |
| Prepared | 2026-10-23 (UTC) |
| Independent review | **Outstanding** |
| Production readiness | **NOT SIGNED OFF** |

## 1. Decision and artifact split

Phase 3B separates the production-established payout controls from the optional owner-agent payout capability. The split is intentional: production currently lacks the owner-agent offer relation, booking snapshot columns, and ledger type. Core payout hardening must not inherit those schema dependencies, and the application’s owner-agent offer flow must not be removed.

### Core candidate

- Source migration: `supabase/migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql`.
- Guarded production proposal: `supabase/operations/proposals/payout_integrity_phase3a.sql` (retained path; updated to a Phase 3B core-only wrapper). It remains outside normal migration discovery and is pinned to the refreshed production RPC fingerprints and core catalog preconditions.
- Core payout allowlist: `accommodation_revenue`, `mandatory_charges`, `partner_commission`, `closing_agent_commission`, and `referral_reward`. No owner-agent relation, snapshot column, or owner-agent ledger type is referenced by the core SQL.
- The core SQL preserves the established function signatures and observed authenticated/service-role access paths. Its private extension hooks default-deny types not in core; only the separate extension proposal may replace them.

### Owner-agent extension candidate

- Guarded proposal only: `supabase/operations/proposals/payout_integrity_owner_agent_extension_phase3b.sql`.
- It does not create or rewrite owner-agent schema, offers, booking snapshots, ledger types, or triggers. It requires the complete owner-agent offer/agreement/snapshot schema, validated constraints and ledger type, the booking-once unique index, the offer/snapshot/netting/payout/reversal triggers, and the core private hooks.
- It replaces only the private type and attribution hooks. The payout check binds the beneficiary, accepted offer, property, acceptance time, immutable booking snapshot, commission basis/rate/fixed amount, and calculated amount. It locks the offer row after the core updater has locked the booking and ledger.
- The existing offer/acceptance/application functionality is retained. Without the separately installed database extension, the core updater rejects the owner-agent payout type; it does not erase or silently reinterpret owner-agent ledger entries.

### Application rules

`src/lib/payoutGovernance.ts` now distinguishes the five core payout types from the retained owner-agent extension type. Existing store/admin screens continue to recognize owner-agent commission rows, keep commissions out of manual adjustment choices, show recipient context, and restrict paid-status choices. A web deployment remains a separate release decision.

## 2. Fresh production evidence (read-only)

The project was queried read-only on 2026-10-23 UTC. No production function was invoked, no ledger row was read or changed by a payout RPC, and no migration or DDL/DML was run.

| Object / evidence | Refreshed observation |
|---|---|
| `update_payout_status(uuid,text,text)` | Normalized body fingerprint `8b2241e10d59d63b3b3a20c367c07ce1`; owner `postgres`; `SECURITY DEFINER`; `search_path=""`; ACL `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`. Existing body checks active admin and valid status, but lacks mandatory payable type, mandatory beneficiary, completed-booking gate, strict booking attribution, and paid-terminal behavior. |
| `record_ledger_adjustment(text,text,integer,text,text,text,integer,text)` | Fingerprint `c55278f07c52d3cb651cc8ad7766fc88`; owner `postgres`; security-definer, pinned empty search path; authenticated/service-role execution; no beneficiary argument. |
| Ledger type/status checks | Existing production types include five core payout types: owner accommodation/mandatory settlement plus partner, closing-agent and referral commissions. `owner_agent_deal_commission` is absent. Payout statuses are `not_applicable`, `pending`, `approved`, `paid`, `reversed`, and `withheld`. |
| Beneficiary and core columns | `booking_payment_records.beneficiary_user_id` is nullable `uuid`, FK to `profiles(id)` with `ON DELETE SET NULL`. Supplemental information-schema queries confirmed the data types used by the core precondition wrapper. |
| Owner-agent objects | `owner_agent_deal_offers`, owner-agent booking snapshot columns, owner-agent indexes, and owner-agent ledger type are absent. |
| Triggers and neighboring routines | Production has `hold_unverified_partner_payout`, `complete_network_partner_referral_reward`, and `release_verified_partner_payouts`; the hold trigger is a security-definer function with empty search path. Booking transition, payment confirmation, and refund functions contain booking-row locks and touch related ledger paths. |
| Grants and RLS | Ledger RLS is enabled. `anon` has no ledger SELECT; `authenticated` has SELECT but no INSERT/UPDATE; `service_role` has server-side privileges. The updater has the observed `authenticated` and `service_role` EXECUTE grants and no anon path. |
| Migration history | 63 production migration rows; latest is `20261217182520`. No Phase 3A/3B payout migration is applied. Supabase branch listing showed only default `main`; `hamlet-dev` is inactive and unused. |

The detailed read-only record and schema-history caveats are in [`MIGRATION_RECONCILIATION.md`](../production-readiness/MIGRATION_RECONCILIATION.md). A normalized function fingerprint is a drift guard, not proof of semantic equivalence or a complete catalog comparison.

## 3. Core behavior and invariants

1. Both RPCs require a non-null authenticated user, admin role, and active account. The database remains authoritative; client-side guards are not security controls.
2. Only the five established core payout types may be paid. Unsupported accounting rows fail closed. Approval/payment require a completed booking and positive ledger amount.
3. Owner settlement rows (`accommodation_revenue`, `mandatory_charges`) must have no `beneficiary_user_id`.
4. Commission approval/payment requires a non-null beneficiary, active eligible partner account, and the existing HAMLET payout identity verification. Attribution is checked against the earning record:
   - `partner_commission`: matching property-access assignment, written commission note/rate, applicable grant/revocation window, and amount;
   - `closing_agent_commission`: exact booking closing agent;
   - `referral_reward`: matching reward row, referrer, referred member, booking direct-referrer, amount, reward status and active eligibility.
5. `paid` is terminal through `update_payout_status`; repeated `paid → paid` is idempotent. This does not make direct privileged SQL or separately authorized writers immutable; those paths still require inventory and review.
6. Payout lock order is booking → referral-reward row when applicable → payout ledger row. The function rechecks previewed booking/type/beneficiary values after acquiring locks. Production booking transition, payment confirmation, and refund routines were read-only-confirmed to use booking-row locks; PGlite does not establish a real two-session PostgreSQL lock race.
7. `record_ledger_adjustment` keeps the active-admin financial correction path and `admin_audit_log` entry. It does not accept or infer a beneficiary and rejects core commission types; the owner-agent extension type remains outside the core manual allowlist. These controls do not authorize a bank transfer.
8. Core hooks for non-core payout types are private and default-deny. The core migration can apply when owner-agent relations, snapshot columns, and type are absent.

## 4. Extension dependency contract

The owner-agent extension is a separate production change and remains blocked on current production schema drift. It requires, at minimum:

- `owner_agent_deal_offers` with accepted-agent, property, commission terms and acceptance fields;
- validated offer terms and acceptance-consistency constraints;
- all booking-time snapshot fields plus a validated snapshot consistency constraint and the immutable-snapshot trigger;
- ledger type constraint including `owner_agent_deal_commission`, plus the unique once-per-booking index;
- enabled triggers that apply the offer snapshot, net the owner settlement, create the agent payable, and reverse unpaid owner-agent payouts on booking exit;
- the core private payout hooks, active-admin checks and payout identity helper.

The wrapper checks the exact required columns/types, FK links, constraint names/terms/validation, indexes, enabled trigger attachment/event/function, and helper security settings. It fails before function replacement when any dependency is missing. This extension cannot be applied to the current production baseline.

## 5. Validation evidence and limits

| Check | Result |
|---|---|
| Core/extension PGlite and client governance tests | Focused Phase 3B run: `supabase/tests/payout_integrity.test.ts` and `src/lib/payoutGovernance.test.ts`: **2 files, 13 tests passed**. Includes core types, unsupported type, active-admin/suspended-admin authorization, completed booking, beneficiary and booking attribution, identity hold/release, paid-terminal downgrades, audit-logged manual accounting adjustments, PGlite payout/completion race schedule, reversal idempotency, core-without-owner-agent schema, extension preconditions and owner-agent attribution/amount checks. |
| Core without owner-agent schema | PGlite initializes all applicable migrations with the offer, snapshot, and API-grant migrations excluded. It confirms those relations/columns/type are absent, the core extension hook denies the owner-agent type, and the core updater executes without referencing the missing schema. |
| Owner-agent extension with full local schema | The guarded extension proposal executed in PGlite against the full local offer/snapshot/constraint/index/trigger schema. Owner-agent payout was denied before the extension, then permitted only after the accepted offer, immutable booking snapshot, identity and amount checks passed. This is not a disposable Supabase rehearsal. |
| Core production wrapper | Candidate contains the exact core migration and checks the refreshed production function fingerprints and core schema. PGlite's local payout function differs from the recorded production baseline, so the wrapper test confirms it aborts without replacing the local function. The wrapper has **not** been run against production or a production-shaped disposable Supabase database. |
| Concurrency | PGlite exercises payout and completion requests scheduled with `Promise.allSettled` and checks final invariants; the test does **not** model independent PostgreSQL sessions or prove real lock behavior. Production function definitions show booking locks, but an isolated Supabase two-session race remains required. |
| Full suite / static checks | `npm test -- --reporter=dot`: **99 files, 704 tests passed**; `npm run lint`, `npx tsc --noEmit`, and `npm run build` passed. The Next.js 15.5.29 build generated all 85 static pages and emitted a non-blocking warning that the Next.js ESLint plugin was not detected. Detailed Phase 3B status and validation limits are recorded in `docs/production-readiness/PHASE_3B_COMPLETION_REPORT.md`; these local checks do not constitute independent review or production approval. |
| Production and rehearsal | **Read-only catalog baseline only. No production writes, migration, deployment, or payout invocation. No disposable Supabase rehearsal was performed.** |

## 6. Operational risk, rollback and release sequence

| Area | Assessment |
|---|---|
| Ledger data | Neither proposal writes or backfills ledger rows. Historical beneficiary attribution is not guessed or repaired by this change. |
| Newly blocked operation | Core manual commission creation remains blocked. Core payout status changes to unsupported ledger types are rejected. The owner-agent payout type remains unavailable until its independent schema and handler are approved/rehearsed. |
| Paid/reversed lifecycle | The paid-terminal guard applies through the core updater; other privileged mutation paths and booking-exit/reversal functions must be inventoried and tested in the isolated rehearsal. |
| Locks | Booking-first serialization is expected to coordinate completion/transition, payment confirmation, refund and payout. Measure actual two-session waits/deadlocks against sanitized production-shaped data before approval. |
| Rollback | No rollback SQL is authorized here. Before any production replacement, capture and review exact pre-change function definitions, owners, `proconfig`, and ACLs for both RPCs. The proposal’s refreshed fingerprints are a precondition, not rollback material. Restore only the exact captured production definitions and grants if rollback is approved. The extension proposal replaces private hooks only; rollback still needs captured hook definitions/ACLs and a controlled plan. |
| UI | Existing admin/store owner-agent support remains. Any web release is separate and must use an exact reviewed commit, not the broad worktree. |

Required order after all approvals: complete read-only reconciliation and backup/restore proof; rehearse core against a production-shaped disposable Supabase database, including real session races and rollback; independently review and approve the core; apply one guarded core unit via the approved mechanism; verify its catalog/API behavior; only later consider the owner-agent schema family and extension as a separate approved change; separately approve a clean web artifact if needed. Do not run `supabase db push`, change migration history, deploy, or invoke production payout functions from this checkout.

## 7. Required approvals

No approval is recorded. Before any production action, obtain named Product/Finance, Database, and Security approvals for the exact candidate and all of the following:

- [ ] Independent review of core SQL, lock protocol, ACLs, data types, and all direct payout-status writers.
- [ ] Current pre-change catalog/data snapshot, backup/restore and exact rollback procedure.
- [ ] Disposable Supabase rehearsal against sanitized production-shaped schema/data, including retry/idempotence, payout/booking/refund concurrency, PostgREST role checks, and full before/after catalog diff.
- [ ] Monitoring, lock/deadlock thresholds, change window, and post-change verification plan.
- [ ] Separate Product/Finance and Database/Security approval of the owner-agent schema family and its payout extension if that feature is to be enabled in production.
- [ ] Separate Vercel approval for a clean, reviewed frontend commit; do not deploy the current broad worktree.

See [`PHASE_3B_COMPLETION_REPORT.md`](../production-readiness/PHASE_3B_COMPLETION_REPORT.md) for final local verification, production-baseline evidence, rehearsal status, and the independent-review decision.
