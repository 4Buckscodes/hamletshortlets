# HAMLET Phase 2 production-readiness report

**Date:** 2026-10-23<br>
**Branch:** `arena/3c14da5f-hamletshortlets` (active; no branch switch)<br>
**Base HEAD:** `4e1ac8d78046041e2f2c4aef9099cc551a2570d2` (same as `origin/main` at inspection).<br>
**Validated source candidate SHA:** `99484e81a93830fab83db839c1f905b69e0911df` (the code/test tree exercised above; subsequent changes before this report revision were documentation-only).<br>
**Decision:** **NOT READY / NOT SIGNED OFF.** No production changes were made. PR #263 remains open and unmerged.

## Eight readiness questions

### 1. Is PR #263's migration safe for optional `net`, least-privilege, cron-preserving, and verified on the PR itself?

**No — active-branch proposal work only.** `supabase/operations/proposals/public_view_rpc_pg_net_acl.sql` guards the optional `net` block, revokes PUBLIC/API-role access, proposes retaining only `postgres` for the observed `net.http_post(text,jsonb,jsonb,jsonb,integer)` cron path, handles global and `IN SCHEMA public` function defaults, and contains no broad exception handler. PGlite proposal tests cover absent/present `net`, PUBLIC/anon/authenticated/postgres before/after ACLs, explicit postgres grants, future defaults, and idempotence. The proposal tests passed **2 files / 12 tests**. However, the checked-in `20261212160000_restrict_pg_net_to_trusted_roles.sql` also grants `service_role` and `supabase_functions_admin`; whether Supabase workflows need those grants is unverified. The proposal and migration do not yet have a reconciled, approved least-privilege allowlist.

The actual PR #263 migration is on a different ref (`security/reconcile-public-view-and-rpc-acls`, head `7ff0a269fb13e20bbaa6e5f1df9b270defe9d356`). It was not modified or tested on that ref, because this session must remain on the active Arena branch. The proposal also has a public-view guard that intentionally fails against the current production whole-row view. PR #263's requested fix and exact PR rerun remain open work.

### 2. Are database test setup, partial setup, teardown, and cleanup failures visible and safely handled?

**Locally addressed and tested.** Migration files are loaded before opening PGlite; bootstrap/setup and migration errors are retained; partially initialized instances are closed; cleanup errors are aggregated without replacing the original cause; the test registry closes only instances it created and surfaces teardown errors. The helper tests exercise bootstrap failure, a later migration failure after partial setup, cleanup failure, and ordinary teardown failure. The full suite passed.

### 3. Is the actual disposable Supabase startup failure diagnosed, and did the integration tests execute?

**Partially diagnosed; isolated Supabase result NOT VERIFIED.** The workspace has no Docker or Podman binary, no `/var/run/docker.sock`, and no `/home/user/.supabase/profile`; Supabase CLI 2.121.0 `supabase start --debug` exits 1 with the missing runtime/profile diagnostics. The GitHub-hosted failure is separate: workflow evidence shows `npx supabase start` failed before `npx supabase test db`; prior CI job-log retrieval returned EOF, so the failed remote service/root cause remains unknown. No local integration job was skipped or converted to a no-op.

The PGlite suite does execute repository migrations and SQL tests, but it is not an isolated Supabase stack and does not validate PostgREST, Storage API, pg_net, pg_cron, or platform services. A Docker-capable runner must produce a passing actual Supabase result before this gate closes. See [`CI_FAILURE_ANALYSIS.md`](./CI_FAILURE_ANALYSIS.md).

### 4. Is repository/production migration history fully reconciled with a safe execution order?

**No — partial, targeted catalog comparison only.** The repository has **73** migrations; production has **63** ledger versions; **54** version strings are shared, **19** local-only and **9** production-only. Targeted table/function/index comparisons classify selected timestamp/version skews, absent Wayfinder/owner-agent schema families, missing payment/refund objects, and material production security-function drift. Fresh read-only verification found production `update_payout_status` matches the earlier identity-hold body (`8b2241e10d59d63b3b3a20c367c07ce1`) but not the latest local payout-guardrails body (`04abd88fa37559ba176c314b6a997f3d`); production lacks three final guards. The complete schema/source/checksum/constraint/policy/trigger/ACL comparison is not finished. No `db push`, manual migration repair, or historical rewrite was performed. Safe next order and discrepancy matrix are in [`MIGRATION_RECONCILIATION.md`](./MIGRATION_RECONCILIATION.md).

### 5. Is production `net` reachable through exposed PostgREST schemas and application configuration?

**NOT VERIFIED.** Production SQL ACLs currently allow PUBLIC/API-role usage and EXECUTE, but effective SQL privileges do not prove API exposure. The inspected session had no `pgrst.db_schemas` setting and no PGRST-related role/database setting; local `supabase/config.toml` is not production evidence. Repository application/Edge Function code has no direct `net.*` or `.schema('net')` call, but that does not prove production schema exposure. No production HTTP function was invoked. Do not upgrade this answer without an authorized configuration view or isolated API rehearsal.

### 6. Were property-media and private guest-ID Storage flows rehearsed in isolation without real customer documents or production Storage?

**Partially at SQL-policy level; actual Storage API rehearsal NOT DONE.** PGlite proposal tests verify property-media upload-folder checks, uploader/admin deletion, cross-user rejection, uploader/admin listing, that anon retains the existing `storage.objects` SELECT grant while RLS hides paths, and that the bucket remains public. Existing guest-ID tests verify the private bucket, own-folder upload metadata, owner/admin row access, and submit/review RPC behavior. These tests use synthetic fixtures only. They do not exercise the Supabase Storage HTTP/SDK/XHR upload and upsert paths, public URL delivery, signed-URL expiry, or real isolated Storage service. No real customer documents or production Storage objects were used. See the storage flow notes in the reconciliation and ACL documents.

### 7. Did the requested local validations, PR migration tests, isolated Supabase tests, and CI evidence all pass?

**Local checks passed; external/integration gates did not.** Current-working-tree results:

| Check | Result |
|---|---|
| `npm run lint` | Passed |
| `npx tsc --noEmit --pretty false` | Passed |
| `npm test -- --reporter=dot` | **97 files / 691 tests passed** |
| `npm run build` | Passed; **85** static pages generated; non-blocking warning: Next.js ESLint plugin not detected |
| `npm audit --omit=dev` | Passed; 0 vulnerabilities |
| `npm audit` | Passed; 0 vulnerabilities |
| Targeted ACL/lifecycle PGlite tests | **2 files / 12 tests passed** |
| `git diff --check` | Passed after documentation finalization |
| Exact PR #263 migration tests/checks | **Not run on PR ref** |
| `npx supabase test db` on a real local/isolated Supabase stack | **Not run; Docker unavailable** |
| Browser E2E (`npm run test:e2e`) | Not run in this Phase 2 continuation |

Remote PR #263 is still **OPEN / DRAFT** at head `7ff0a269fb13e20bbaa6e5f1df9b270defe9d356`; its merge state is **UNSTABLE**. Current check results show runs `50158967569` and `50158967631` failing, including database job `154676401223` failing at stack start; `Supabase Preview` is skipped. These are not results for the current working tree. No new CI run was generated from this branch.

### 8. Has an independent A-to-Z pre-merge verification signed off this exact candidate?

**No — NOT COMPLETED.** The implementation author reviewed the changed files, kept changes on the active branch, checked that no tracked migration changed, ran the local validation suite, and recorded production changes as prohibited. There is no independent reviewer attestation, no green exact-head PR run, and no real isolated Supabase/Storage rehearsal. Do not treat this report as independent pre-merge approval.

## A-to-Z release gate checklist

| Gate | Evidence / status |
|---|---|
| Branch and scope | Active branch retained; PR #263 not switched to or changed. |
| Production safety | All production access was read-only; no deployment, `db push`, secret/config change, function invocation, or storage write. |
| Migration source | No file under `supabase/migrations` changed; proposals remain under `supabase/operations/proposals`. |
| ACL behavior | PGlite proposal tests pass for absent/present schema, PUBLIC/API roles, postgres cron grant, defaults and repeat application. The proposed revocation of `service_role`/`supabase_functions_admin` conflicts with the checked-in ACL migration and is not approved pending platform-workflow verification. Production PostgREST reachability remains **NOT VERIFIED**. |
| DB lifecycle | Setup/partial setup/cleanup/teardown tests pass and errors remain visible. |
| Migration history | Targeted comparisons recorded; full reconciliation remains incomplete. |
| Storage | Synthetic PGlite policy/RPC behavior covered; actual isolated Storage API flow remains untested. |
| Local code quality | Lint, TypeScript, full tests, build and both npm audits passed on the working tree. |
| Exact PR evidence | PR #263 checks remain failed; no rerun on the updated PR head. |
| Independent approval | Not supplied; change register is entirely blocked. |

## Required next steps before any sign-off

1. Reconcile the checked-in versus proposed pg_net trusted-role allowlists with platform-workflow evidence, then have the PR owner carry the approved optional-`net`/default-ACL changes to PR #263 itself and run that migration's tests on its exact head; keep the PR open until all checks pass.
2. Rerun the actual isolated Supabase job on a Docker-capable runner with service diagnostics; retain the migration/test result rather than treating PGlite as a replacement.
3. Complete the catalog/source reconciliation and get named database/security/product approvals, with a tested restore/rollback order.
4. Obtain authoritative production PostgREST exposed-schema evidence without invoking production HTTP functions; until then, mark `net` API reachability NOT VERIFIED.
5. Rehearse the application property-media and private guest-ID Storage flows against isolated Supabase Storage with synthetic, non-customer data.
6. Obtain independent A-to-Z review and attach its exact candidate SHA and CI evidence to [`PRODUCTION_CHANGE_APPROVAL_REGISTER.md`](./PRODUCTION_CHANGE_APPROVAL_REGISTER.md).

**No production change is approved.** Keep all PRs open and unmerged, keep proposals outside `supabase/migrations`, and do not sign off readiness until every gate is closed.
