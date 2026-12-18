# Database ACL remediation — Phase 2

**Evidence date:** 2026-10-23<br>
**Scope:** production `net` ACLs, PostgREST reachability evidence, and the isolated ACL proposal<br>
**Disposition:** proposal/tests only; **no production ACL, default privilege, migration, or function was changed or invoked.**

## Production read-only findings

### `net` schema and `http_post`

- `net` is owned by `supabase_admin`. Its observed schema ACL includes USAGE for `PUBLIC`, `anon`, `authenticated`, `service_role`, `supabase_functions_admin`, and `postgres`.
- `net.http_post(text,jsonb,jsonb,jsonb,integer)` currently has `proacl = NULL`; PostgreSQL's default function ACL therefore supplies PUBLIC EXECUTE. Effective EXECUTE was true for `anon`, `authenticated`, `service_role`, and `postgres`.
- Six active `pg_cron` jobs run as `postgres`; five active commands reference `net.http_post`. Their raw command text was not copied into this report. The existing cron caller must remain able to use the exact `http_post` signature.
- The production `net` schema owner and SQL grants do not establish that PostgREST exposes the schema. In the database session inspected, `current_setting('pgrst.db_schemas', true)` was NULL and `pg_db_role_setting` contained no PGRST/PostgREST schema key. Local `supabase/config.toml` lists only `public` and `graphql_public`, but local configuration is not production configuration. A repository search found no application/Edge Function call to `net.*`, `pg_net`, or `.schema('net')`; the current application therefore supplies no evidence of a direct `net` call, but it cannot establish the platform's production exposed-schema setting. **Production `net` reachability through REST/PostgREST remains NOT VERIFIED.** No production HTTP function was called.

### Function default ACLs

Read-only catalog inspection found public-schema function defaults for creators `postgres` and `supabase_admin` that include EXECUTE grants to `anon`, `authenticated`, `postgres`, and `service_role`. A global default-privilege revoke does not remove those per-schema grants. Any remediation must explicitly clear `IN SCHEMA public` defaults as well as the global PUBLIC/API/service-role defaults, then preserve public RPC access only through reviewed explicit grants.

## Proposal-only remediation

`supabase/operations/proposals/public_view_rpc_pg_net_acl.sql` is the isolated proposal. It remains outside `supabase/migrations` and is **not a production change script**. It also contains a public-view owner/explicit-RPC review; its current production precondition intentionally raises on the `to_jsonb(p.*)` production view, so the complete proposal cannot be applied as-is.

The `net` ACL block is narrowly guarded by `to_regnamespace('net')`:

1. If `net` is absent, only this optional ACL block is skipped; no broad exception handler catches or hides any failure.
2. If present, revoke schema USAGE and function EXECUTE from `PUBLIC`, `anon`, `authenticated`, `service_role`, and `supabase_functions_admin` (both direct and PUBLIC-derived access).
3. Grant schema USAGE to `postgres` and EXECUTE on the exact `net.http_post(text,jsonb,jsonb,jsonb,integer)` function to `postgres` when that signature exists. This preserves the observed cron principal without leaving direct API/service-role grants.
4. Revoke global default EXECUTE for `PUBLIC`, `anon`, `authenticated`, `service_role`, and `supabase_functions_admin` for creators `postgres` and `supabase_admin`; separately revoke those defaults `IN SCHEMA public`.
5. When `net` exists, revoke the same API/service defaults from future functions created by `supabase_admin` in `net` and grant future `net` function EXECUTE only to `postgres`.
6. Keep the proposal's reviewed public RPCs explicitly granted to `anon`, `authenticated`, and `service_role`; do not blindly revoke their intended API access.

The explicit postgres grant is a narrowly scoped server-side privilege. Any production use still requires a full dependency review, named approvals, an isolated Supabase rehearsal, and a rollback/restore plan. The proposal does not assert that PostgREST exposes `net` and does not call any HTTP function.

## Unresolved allowlist mismatch

The checked-in migration `20261212160000_restrict_pg_net_to_trusted_roles.sql` uses a wider trusted-server allowlist: it grants `net` schema USAGE to `postgres`, `supabase_admin`, `supabase_functions_admin`, and `service_role`, and function EXECUTE to `postgres`, `supabase_functions_admin`, and `service_role`. The Phase 2 proposal instead revokes access from `service_role` and `supabase_functions_admin` and retains only `postgres` for the observed cron path. That is an unresolved policy difference, not merely a test detail.

Repository application/Edge Function source has no direct literal `net.*` call, and the observed cron jobs run as `postgres`; neither observation proves that Supabase internal workflows or other server-side consumers do not require the two broader roles. The PGlite ACL tests validate the proposed catalog state, not those platform workflows. Before calling the narrower allowlist the safe least-privilege target, reconcile the checked-in migration, inspect authorized consumers, and exercise relevant workflows on a real isolated Supabase stack. Until then, this proposal is **not approved for PR or production use**; no production ACL changed.

## Isolated PGlite evidence

`supabase/tests/production_acl_proposals.test.ts` covers the proposal in two catalog states:

- **Absent `net`:** the full proposal successfully executes before the test fixture creates `net`; this exercises optional-schema absence.
- **Present `net`:** a harmless `net.http_post`-shaped function is owned by `supabase_admin`, with broad initial PUBLIC schema/function grants. The test snapshots direct and effective ACLs, applies the proposal, verifies PUBLIC/anon/authenticated access is removed, verifies direct postgres schema/function grants are present, verifies service-role and `supabase_functions_admin` access is removed, then reapplies the proposal and compares the ACL snapshot for idempotence.
- **Defaults:** the fixture seeds production-shaped `IN SCHEMA public` function defaults, then verifies newly created public and net functions receive no PUBLIC/API/service-role EXECUTE. A future `net` function created by `supabase_admin` retains postgres EXECUTE.
- **Explicit public RPCs:** tests verify intended API grants remain while broad PUBLIC EXECUTE is absent.
- **Public view:** tests ensure the proposal aborts before changing ACLs when `public_properties` uses a whole-row projection.

The targeted run on the current working tree passed **2 test files / 12 tests**. This is an isolated PGlite catalogue test, not PR #263's CI result and not a real Supabase stack/pg_net/cron/PostgREST rehearsal. `postgres` is a superuser in PGlite, so tests assert its direct ACL entries as well as effective privilege checks; a superuser's effective privilege check alone would not prove a grant.

## Production and PR gates

- Production privilege state remains unchanged.
- PR #263 is a different ref (`security/reconcile-public-view-and-rpc-acls`, head `7ff0a269fb13e20bbaa6e5f1df9b270defe9d356`). The active Arena branch cannot switch to or modify that ref. Its migration has not been updated or rerun by this work; the proposal test must not be presented as proof that PR #263 is fixed.
- The exact production PostgREST exposed-schema configuration is unavailable in the read-only evidence. Keep the reachability answer **NOT VERIFIED** until an authorized platform configuration view or a non-production API rehearsal resolves it.
- See [`MIGRATION_RECONCILIATION.md`](./MIGRATION_RECONCILIATION.md), [`CI_FAILURE_ANALYSIS.md`](./CI_FAILURE_ANALYSIS.md), and [`PRODUCTION_CHANGE_APPROVAL_REGISTER.md`](./PRODUCTION_CHANGE_APPROVAL_REGISTER.md) for dependent gates.
