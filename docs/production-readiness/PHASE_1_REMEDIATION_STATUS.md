# Phase 1 remediation status — carried forward into Phase 2 (updated 2026-10-23)

**Branch:** `arena/3c14da5f-hamletshortlets` (active)<br>
**Repository baseline HEAD:** `4e1ac8d78046041e2f2c4aef9099cc551a2570d2`<br>
**Production changes:** none. All Supabase production queries were read-only; no production migration, SQL mutation, Edge Function deployment, secret/configuration change, or Storage write was made. PR #263 remains open and unmerged.

This document preserves Phase 1 remediation evidence. Phase 2 results and unresolved readiness gates are in [`PHASE_2_COMPLETION_REPORT.md`](./PHASE_2_COMPLETION_REPORT.md).

## Remediation and current-tree validation

- Paystack checkout initialization binds the provider reference before returning the authorization URL and fails closed if binding is absent, refused, or mismatched. The webhook verifies the booking/reference pair before confirmation and keeps unbound signed charges retryable unless reconciliation succeeds. Production catalog inspection did not find all required binding/unapplied-payment RPCs; these application changes must not be deployed before additive SQL and production migration-state review.
- `supabase/operations/proposals/paystack_checkout_reference_binding.sql`, `public_view_rpc_pg_net_acl.sql`, and `property_media_storage_listing_acl.sql` are proposal-only SQL files outside `supabase/migrations`. They are not production/deployment artifacts.
- PGlite test initialization preloads migration files before opening the database, closes a partially initialized instance, retains setup and cleanup errors separately, and avoids cleaning resources it did not create. Regression coverage now includes bootstrap/setup failure, partial migration setup, failed cleanup, and ordinary teardown failure.
- Dependency updates raise Vite/Vitest to compatible patched releases, pin PostCSS 8.5.35 through an npm override, and refresh the lockfile. No framework-major upgrade was made. See [`DEPENDENCY_REMEDIATION.md`](./DEPENDENCY_REMEDIATION.md).
- Phase 2 current-working-tree validation: `npm run lint` — passed; `npx tsc --noEmit --pretty false` — passed; `npm test -- --reporter=dot` — **97 files / 691 tests passed**; `npm run build` — passed and generated **85** static pages; `npm audit --omit=dev` and `npm audit` — **0 vulnerabilities** each. Build warning: Next.js ESLint plugin was not detected. The targeted ACL/lifecycle run passed **2 files / 12 tests**. `git diff --check` is recorded in the Phase 2 report.
- `supabase start --debug` could not launch in this workspace: Supabase CLI 2.121.0, no Docker or Podman executable, no `/var/run/docker.sock`, and no `/home/user/.supabase/profile`. PGlite tests execute repository migrations and database tests but are not a substitute for the isolated Supabase stack. The remote PR database job still fails during stack startup; see [`CI_FAILURE_ANALYSIS.md`](./CI_FAILURE_ANALYSIS.md).

## Read-only production findings

### Migration history and schema drift

The repository has **73** migration files; production has **63** ledger versions; **54** exact version strings are shared, with **19** local-only and **9** production-only. Selected production object/function comparisons identify equivalent, partial, absent, and security-relevant definition drift. The full catalog/checksum reconciliation is incomplete; no migration version was inserted, repaired, or rewritten. See [`MIGRATION_RECONCILIATION.md`](./MIGRATION_RECONCILIATION.md) for the categorized inventory and safe order.

### Public property view

Production `public.public_properties` remains owned by `postgres`, has `security_barrier=true` in the prior read-only inspection, and its definition includes `to_jsonb(p.*)`. The local explicit-projection/view-owner hardening version is absent from production history. The current ACL proposal aborts on a whole-row projection. Do not transfer ownership or change its grants until its public projection and RLS behavior are reconciled.

### Payment and financial RPCs

Production has `confirm_booking_payment_webhook(...)`, but the catalog check did not find the local `bind_paystack_checkout_reference`, `verify_paystack_checkout_reference`, or `record_unapplied_provider_payment` functions. Production refund/caution functions differ from the local stricter definitions; the local refund-reference unique index was not found. A fresh read-only comparison confirmed that production `update_payout_status(uuid,text,text)` has fingerprint `8b2241e10d59d63b3b3a20c367c07ce1` (the earlier local identity-hold body), not the latest local guardrails fingerprint `04abd88fa37559ba176c314b6a997f3d`. Production lacks the final payable-record-type allowlist, completed-booking precondition, and paid-payout reversal guard. Production owner/ACL/search_path were inspected; no production function was invoked. Changes that depend on missing routines, financial constraints, or unverified payout hardening remain blocked.

### `pg_net`, default privileges, and PostgREST reachability

The read-only catalog snapshot shows schema `net` USAGE granted to `PUBLIC`, `anon`, `authenticated`, `service_role`, `supabase_functions_admin`, and `postgres`. `net.http_post(text,jsonb,jsonb,jsonb,integer)` has a NULL ACL (default PUBLIC EXECUTE), making EXECUTE effective for API/service roles. Six active cron jobs run as `postgres`; five use `net.http_post`, so any ACL proposal must preserve the exact `postgres` path. The checked-in ACL migration retains `service_role` and `supabase_functions_admin`, while the Phase 2 proposal revokes them; no isolated Supabase evidence establishes whether those roles are required by trusted platform workflows, so the final allowlist remains unresolved. Production public-schema function defaults for creators `postgres` and `supabase_admin` include API-role grants; global default revokes alone are insufficient, so the proposal also explicitly clears `IN SCHEMA public` defaults.

The session's `pgrst.db_schemas` setting was NULL and no PGRST/PostgREST schema key appeared in role/database settings. Local `supabase/config.toml` exposes `public` and `graphql_public`, but does not establish production API exposure. **Production `net` REST/PostgREST reachability remains NOT VERIFIED.** No production HTTP function was invoked. Details: [`DATABASE_ACL_REMEDIATION.md`](./DATABASE_ACL_REMEDIATION.md).

### Storage

Production `property-media` is public, 5 MiB, JPEG/PNG/WebP; `guest-ids` is private, 5 MiB, JPEG/PNG/WebP/PDF. The public property-media object-path listing policy remains broader than desired; uploader/admin upload and owner/admin delete policies were observed. PGlite tests cover property-media policy-level insert/list/delete effects, assert anon retains the `storage.objects` SELECT grant while RLS hides paths, and exercise guest-ID private-bucket/RPC behavior. They do not exercise the Supabase Storage HTTP API, XHR/SDK upload, public URL delivery, signed URL expiry, or a real isolated Storage service. No real customer documents, production bucket objects, or customer images were used.

## Remaining blockers

1. Reconcile whether `service_role` and `supabase_functions_admin` are required by Supabase workflows, then carry the approved optional-`net`/default-ACL correction to PR #263 itself and rerun that exact PR's checks. This active branch did not update the other ref.
2. Diagnose the remote `supabase start` failure using service logs from a Docker-capable runner; do not skip/no-op the job. Obtain a passing isolated Supabase migration/test result.
3. Finish full schema/source/constraint/policy/index/trigger/ACL comparison and safe migration-version mapping; do not use `db push` or rewrite history.
4. Obtain production PostgREST exposed-schema evidence without calling a production HTTP function; keep `net` reachability **NOT VERIFIED** meanwhile.
5. Rehearse property-media and private guest-ID app flows against an isolated Supabase Storage API with synthetic data only.
6. Obtain named approvals, rollback/restore evidence, and independent A-to-Z pre-merge verification. All entries in [`PRODUCTION_CHANGE_APPROVAL_REGISTER.md`](./PRODUCTION_CHANGE_APPROVAL_REGISTER.md) remain blocked.

**Production readiness is not signed off.** Keep PRs open and unmerged; make no production migration or function deployment until each blocker is closed through the approval register.
