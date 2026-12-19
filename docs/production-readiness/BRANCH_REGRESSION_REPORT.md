# Branch comparison — Phase 1 baseline

**Scope:** read-only comparison performed before remediation edits.<br>
**Working branch:** `arena/3c14da5f-hamletshortlets`<br>
**Baseline HEAD / `origin/main`:** `4e1ac8d78046041e2f2c4aef9099cc551a2570d2`<br>
**Initial worktree:** clean. No source or production changes had been made at the time of this comparison.

## Branch ancestry and PR status

All five hardening refs share merge base `4fe19cc1bf15589c285e3a7c84b76cde293d635f`. Each is behind current `main` by 12 commits. The right-hand count is commits unique to that branch; it is not a measure of review readiness.

| Stage | PR | Branch tip | `main-only / branch-only` commits | PR state / checks at baseline |
|---|---:|---|---:|---|
| Database / payments | #247 | `1dd74b95d387806528c04443c0ff35150646a776` | 12 / 40 | Open; HAMLET CI, PGlite, build, browser and isolated Supabase checks green; Supabase Preview skipped |
| Auth / permissions | #248 | `db8c3c8f4ea3336003d9ec15eb66bc054f13a11b` | 12 / 8 | Open; HAMLET CI, PGlite, build, browser and isolated Supabase checks green; Supabase Preview skipped |
| Integrations / E2E plan | #249 | `b8845eb5b0a7c1f4b75ae3b34bed971c0ce3e32e` | 12 / 1 | Open; lint/test/build green; Supabase Preview skipped; execution plan remains documentation only |
| Performance / accessibility plan | #250 | `7e915ee431586fbaed78065bf958d00dafa6f8f6` | 12 / 1 | Open; lint/test/build green; Supabase Preview skipped; measurements remain pending |
| Legal / monitoring / recovery plan | #251 | `b6795aead48459bcd267432a2e8433601821b442` | 12 / 1 | Open; lint/test/build green; Supabase Preview skipped; approvals and restore rehearsal remain pending |

PR #263 is a separate open PR (`security/reconcile-public-view-and-rpc-acls` at `7ff0a269fb13e20bbaa6e5f1df9b270defe9d356`), based on `main`. Its latest visible checks were failing: PGlite test initialization failures and the isolated Supabase stack start failure. Details are tracked in [`CI_FAILURE_ANALYSIS.md`](./CI_FAILURE_ANALYSIS.md); no merge or PR update was performed during the baseline.

## RayProp outbox files

Current `main` contains these files, introduced together by `c6d5258647db64ed35ca4ccba6f23c05358b110d` (`feat: prepare RayProp request intake and notification templates`):

- `supabase/functions/rayprop-booking-notifications/index.ts`
- `supabase/functions/rayprop-booking-notifications/messages.ts`
- `supabase/functions/rayprop-booking-notifications/messages.test.ts`
- `supabase/migrations/20261217150000_rayprop_booking_notification_outbox.sql`
- `supabase/operations/schedule-rayprop-booking-email-dispatch.sql`

None of the five hardening branch tips contains these paths. **This is an ancestry gap, not an explicit deletion in the reviewed branch commits:** the outbox commit is on main after their common base. A normal merge of these PRs into current `main` should retain main-side additions; nevertheless, do not rebase a stale tree or replace the current tree wholesale. Verify the merge result retains all five paths and the outbox’s retry/scheduling behavior before any PR is merged.

## Stage 2 RayProp API-key fallback

Current `main` uses `RAYPROP_API_KEY ?? RAYPROP_SANDBOX_API_KEY` in `supabase/functions/rayprop-sync/index.ts`. Stage 2 uses only `RAYPROP_SANDBOX_API_KEY`.

The fallback was introduced by commit `b682332ab448b998078e7c05fce2e725f7550c1f` (`Support RayProp live API credentials`), whose parent is exactly the five branches’ merge base, `4fe19cc1bf15589c285e3a7c84b76cde293d635f`. Stage 2 does not contain that commit; its later constant-time-secret changes are based on the pre-fallback file. No later explicit deletion commit was found. The safe interpretation is **stale-branch omission**, not an intentional credential-retirement change. Preserve both environment names until the provider mode and production configuration are separately approved and validated. No secret values were read.

## Other material branch differences

- PR #247 adds checkout-reference binding and the unapplied-payment path, but its branch also modifies three historical migration files: `20261022130000_app_workflows.sql`, `20261023100000_payments_ledger_and_operations.sql`, and `20261023200000_endpoint_hardening_and_parity.sql`. Treat those edits as migration-history risk. Prefer new additive migrations for any change intended for existing environments; do not rewrite applied history or run `db push`.
- PR #248 adds a shared constant-time comparison helper and updates FX/RayProp internal-secret checks. Its PR description says tests were not run, although the current PR checks are green. Preserve its auth improvement while restoring the live-key fallback during a reviewed refresh from current main.
- PRs #249–#251 are one-commit documentation branches. Their descriptions correctly leave provider/E2E execution, performance measurements, legal approval, monitoring wiring and restore rehearsal pending.

## Commercial pricing baseline

The executable authority remains `src/lib/pricing.ts`: the guest service fee is 20% of the owner accommodation base, included once; mandatory charges and refundable deposits remain separate; (point-in-time note: the foreign-currency uplift described when this report was written was retired on 19 December 2026 — see `docs/adr/0001-retire-fx-buffer.md`). `src/lib/pricing.test.ts` pins the 20% result, allocation examples and no-double-charge behavior. The pricing/payment contract and commercial reconciliation record retire the legacy 3% guest-only fee. No pricing change is proposed in this phase.

## Local validation baseline before remediation

- `npm run lint` — passed.
- `npm test -- --reporter=dot` — 93 files, 664 tests passed (includes PGlite tests).
- `npm run build` — passed on Next.js 15.5.29; build completed type checking and static generation. Warning: Next.js ESLint plugin was not detected.
- Browser tests and local Supabase-stack tests were not run in this baseline; no Chromium or Docker executable was available.
- `npm audit --omit=dev` was already known to fail due unresolved advisories; see [`DEPENDENCY_REMEDIATION.md`](./DEPENDENCY_REMEDIATION.md) for the Phase 1 remediation and current verification.

## Safe branch strategy (no merges performed)

1. Keep `main` and the active Arena branch as the source of truth for the RayProp outbox and current API-key compatibility.
2. Review each PR as a PR diff against current `main`, not as a stale full-tree snapshot. Refresh each branch only through its owner’s reviewed merge/rebase process; this session cannot switch to or push the other branch refs.
3. For #247, move any required edits out of historical migration files into additive migrations and retain the payment-binding tests/logic only after payment review.
4. For #248, carry forward the constant-time comparator while restoring the two-key fallback. Confirm the production secret names through metadata only; never read or log secret values.
5. Keep #249–#251 as separate evidence plans; do not treat their green lint/build checks as proof that their planned tests, measurements, legal review or restore rehearsal occurred.
6. Re-run each refreshed PR’s complete checks and inspect the merge result for the five outbox paths. Keep all PRs open and unmerged until independent verification and owner approval.
