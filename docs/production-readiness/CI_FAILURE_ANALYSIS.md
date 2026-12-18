# PR #263 CI failure analysis — Phase 2 update

**PR:** #263 — `Harden public property view and database RPC privileges`<br>
**PR head recorded in the available evidence:** `7ff0a269fb13e20bbaa6e5f1df9b270defe9d356` (`security/reconcile-public-view-and-rpc-acls`)<br>
**Disposition:** PR remains open and unmerged. This session did not switch to or update the PR branch; the active Arena branch is `arena/3c14da5f-hamletshortlets`.

## Existing CI evidence

The last recorded failed runs are:

- Run `50158967569`, job `154676399661` (`Lint, test and build Next.js MVP`), failed during the unit/PGlite tests.
- Run `50158967631`, job `154676400458` (`Lint, unit/PGlite tests, production build and browser journeys`), failed during the Vitest/PGlite regression suite.
- Run `50158967631`, job `154676401223` (`Isolated Supabase database tests`), failed at **Start disposable Supabase stack**. The migration/database-test step did not run; the `always()` stop step ran.
- The current PR check list also reports **Supabase Preview: skipped**. This is not a successful database or migration test and does not replace the failed isolated database job.

The PGlite annotations reported ten `db.close()` teardown errors across nine suites after migration initialization failed. The original migration/setup failure was obscured by teardown of an unassigned database variable. The active branch now preloads migration files before opening PGlite, disposes a partially initialized instance, preserves the original setup/migration error, reports cleanup errors separately, and only cleans tracked instances. Regression tests cover bootstrap/setup failure, partial migration setup, cleanup failure, and teardown failure.

PR #263's migration `20261217193000_reconcile_public_view_and_rpc_security.sql` also unconditionally addresses `net`; replaying that migration in the no-`net` PGlite environment fails. Its migration is on a different ref and remains unmodified. The current branch's proposal at `supabase/operations/proposals/public_view_rpc_pg_net_acl.sql` guards only the optional `net` block and its PGlite proposal tests cover absent/present `net`, ACLs before/after, direct postgres grants, defaults, and idempotence. **Those tests are not the PR migration's tests and do not prove PR #263 is fixed.**

## Disposable Supabase startup: what is and is not diagnosed

### Workspace facts

The local environment was checked directly:

- Supabase CLI: **2.121.0**.
- `docker` executable: absent.
- `podman` executable: absent.
- `/var/run/docker.sock`: absent.
- `/home/user/.supabase/profile`: absent.
- `supabase start --debug` exited with status 1; diagnostics reported the missing Docker/Podman runtime and the missing profile path.

Therefore the workspace cannot start the disposable local Supabase stack, inspect Docker health, pull images, or read container logs. No isolated Supabase migration/test result exists from this workspace.

### Workflow evidence

`.github/workflows/referral-release-validation.yml` defines the `database-tests` job on `ubuntu-latest` as:

1. checkout;
2. set up Node 22;
3. `npm ci`;
4. `npx supabase start`;
5. `npx supabase test db`;
6. `npx supabase stop --no-backup` with `if: always()`.

The job does not skip the integration tests or replace them with a no-op. In the recorded failed run, `supabase start` returned code 1, so the migration/test step was skipped by normal GitHub Actions failure sequencing, not by a conditional skip. The workflow currently has no `docker info`, Supabase `--debug`, failed-service inventory, or service-log collection step.

### Root-cause conclusion and genuine next execution path

The **local workspace limitation is diagnosed**: no container runtime, no Docker socket, and no Supabase profile; the CLI could not start. The **remote GitHub-hosted startup failure is not diagnosed** from available evidence. The check annotation only reports exit code 1. Prior attempts to retrieve the signed GitHub job log returned EOF, so no failing service, image pull, port conflict, Docker-daemon condition, or configuration error can be identified. Do not attribute the remote failure to the migration or claim it is resolved.

The active branch's PGlite suite genuinely executes repository migrations and SQL tests, but PGlite does not execute the Supabase Docker services, PostgREST, Storage API, pg_net, pg_cron, or platform wiring. It is **not a substitute** for the integration job. The genuine isolated path is a runner with a healthy Docker daemon (the existing `ubuntu-latest` job or another approved Docker-capable isolated runner), followed by `supabase start`, `supabase test db`, and `supabase stop --no-backup`, with Docker/Supabase diagnostics retained. Until that run succeeds, the isolated integration requirement is **NOT VERIFIED**. No local no-op or skip was introduced.

## Phase 2 targeted proposal tests

On the active branch, the targeted PGlite command:

```text
npx vitest run supabase/tests/production_acl_proposals.test.ts supabase/tests/helpers/testDb.test.ts --reporter=dot
```

passed **2 files / 12 tests** after the ACL and lifecycle changes. It validates local proposal behavior only. It neither runs the PR #263 migration at its head nor launches Supabase.

The complete current-tree validation results and the unchanged remote PR check evidence are recorded in [`PHASE_2_COMPLETION_REPORT.md`](./PHASE_2_COMPLETION_REPORT.md).

## Required follow-up

1. Reconcile the checked-in and proposed pg_net trusted-role allowlists against Supabase workflow dependencies. Then the PR owner must apply the approved optional-`net` ACL block and corrected default-privilege handling to PR #263 itself, without a broad migration exception, and run that exact migration's tests on the PR ref.
2. Rerun PR unit/PGlite, lint/build/browser, and isolated Supabase checks on the updated PR head; keep it open and unmerged until green.
3. On a Docker-capable runner, capture `docker info`, Supabase CLI version, `supabase start --debug`, service/container failure diagnostics, and the exact result of `supabase test db`; keep secrets out of logs.
4. Independently reconcile the production view and migration drift before any production change. Production migration execution and `db push` remain prohibited by the standing scope.
