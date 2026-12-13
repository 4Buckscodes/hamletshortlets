# Production change proposal: P-01 — record provider payments that cannot be applied

| | |
|---|---|
| Status | **PROPOSED — awaiting explicit approval. Nothing has been applied or deployed.** |
| Audit finding | P-01 (medium): verified Paystack payments the database refuses are not recorded anywhere |
| Branch / PR | `security/production-hardening-dec-2026`, PR #239 |
| Proposed code | commit `80d8d7c` |
| Target | Supabase project `jopnnevqnwrpldrojmdu` (hamletshortlets, eu-west-1) and Edge Function `paystack-webhook` |
| Prepared | 2026-12-13 |

## 1. Exact change

Two parts, applied in this order.

**A. Database migration** `supabase/migrations/20261212180000_record_unapplied_provider_payments.sql` (additive):

1. Adds the value `unapplied_payment` to the existing CHECK constraint `booking_payment_records_type_check`. The migration reads the constraint's current definition and inserts the value, so every existing allowed type is preserved.
2. Creates `public.record_unapplied_provider_payment(text, text, text, integer, text, text)`:
   `SECURITY DEFINER`, `search_path` pinned to empty, `EXECUTE` revoked from `public`, `anon` and `authenticated`, granted to `service_role` only.
   It validates input, locks the booking row, and writes one `flagged` ledger row plus one `admin_audit_log` entry. Repeat deliveries do nothing (unique index on provider reference, record type and booking).
3. Does **not** modify `confirm_booking_payment_webhook`, any existing row, any other table, any policy, or any other function.

**B. Edge Function** `paystack-webhook` (`handler.ts`, `index.ts`), redeployed from the repo:
when `confirm_booking_payment_webhook` fails with SQLSTATE `P0001` (a business-rule refusal), call the new function and, if it succeeds, answer 200. Transient errors and recording failures still answer 422 so Paystack retries. Signature verification, amount handling and currency rules are unchanged.

Not included: any refund, reallocation or confirmation of money; any change to partial-payment handling (finding P-02); the other migrations on PR #239.

## 2. Reason

When a signed, genuine Paystack payment cannot be applied (payment window closed, booking cancelled or expired, second payment on an already-paid booking, property no longer approved, dates now clashing), the confirmation function raises, the webhook answers 422, Paystack retries a few times and stops. The guest has been charged, but HAMLET's database holds **no record** of it. There is no queue for operations to refund from.

## 3. Expected benefit

- Every verified payment that cannot be applied leaves a flagged ledger row and an audit entry that admins can see in the existing ledger and settlements screens.
- Paystack stops retrying payments that will never succeed.
- No change to what is confirmed, paid out or charged.

## 4. Potential impact

| Area | Assessment |
|---|---|
| Live data today | Read-only check on 2026-12-13: `booking_payment_records` has **0 rows**; all 5 bookings are `cancelled`. No real payment has been processed, so the new path has had no live use. |
| Locks / downtime | Adding the CHECK value rewrites the constraint on an empty table (instant). Function creation is metadata only. No downtime expected. |
| Existing behaviour | Successful and underpaid payments follow the same path as before. Only payments that previously produced an error now produce a flagged row and a 200. |
| Visibility | The ledger table's existing policies let the booking's guest and the property's managers read its rows. The new row's text is generic, and the note holds the database's refusal message (booking reference only, no personal data). |
| Admin UI | `unapplied_payment` appears in the admin ledger with its own label, and in settlements as "unapplied payment". It is not counted in guest-charge totals. |
| Risk of masking a bug | Recording is limited to `P0001` refusals. A bug that raised `P0001` for a payable booking would now produce a flagged row (visible to admins) instead of endless retries. Operations should review flagged rows daily during the first weeks. |
| Rollback side effects | None while no rows exist. Once rows exist, rollback is intentionally blocked (see 7). |

## 5. Dependencies and preconditions

Verified read-only on production on 2026-12-13:

- `booking_payment_records_type_check` exists, has the expected `ARRAY[...]` shape, and does not yet contain `unapplied_payment`.
- The unique index `booking_payment_records_provider_idempotency_idx` exists.
- All 18 columns the new function uses exist on `admin_audit_log`, `bookings` and `booking_payment_records`.
- `confirm_booking_payment_webhook` is executable by `service_role` only.

Still open:

1. **Migration history drift.** Production's migration list differs from the repo: it lacks at least the owner-agent-deal, hybrid-snapshot, admin-payout-guardrail and caution-evidence migrations, and some applied versions carry different timestamps. This migration does not depend on those, but a plain `supabase db push` may refuse or try to apply the missing ones. **Do not use `db push`.** Apply this single file through the method you approve, then record its version. Resolving the wider drift is a separate decision (see the audit's remaining-work plan).
2. **Deployed webhook cannot be diffed** with the repo (no source hash is exposed). Redeploying replaces whatever is live with the repo version, which is the reviewed one.
3. **Rehearsal not yet done on a production-shaped copy.** All testing so far is on PGlite and the CI database job. Recommended before approval: apply to a throwaway Supabase branch or a restored backup. Creating a branch may incur cost, so that needs your approval too.
4. Edge Function secrets (`PAYSTACK_SECRET_KEY`, service role key) are already configured and are not touched.

## 6. Validation evidence

| Evidence | Result |
|---|---|
| CI on `80d8d7c` | HAMLET CI `49072768291` and Referral Release Validation `49072768270`: success, including the isolated Supabase database job (migrations applied to a disposable stack, then database tests run). |
| Local suite | 626 tests pass; `tsc` and `eslint` clean. |
| New database tests (8) | late payment is refused with `P0001`; flagged row created with no revenue rows and booking not confirmed; replay adds no second row or audit entry; cancelled booking; second payment on a paid booking leaves the original confirmation intact; unknown booking, foreign reference, bad currency, negative amount and empty reference are rejected and not recorded; grants are `service_role` only; old record types remain valid. |
| New handler tests (5, plus 12 earlier) | records and answers 200 on a refusal; transient errors (`40P01`, `57014`, network) are not recorded and still answer 422; recording failure answers 422; no recorder wired means old behaviour; unauthenticated request never records. |
| Mutation checks | Four deliberate breakages each failed a test: recording on any error code, ignoring a recording failure, dropping the foreign-reference guard, auditing every replay. |
| Rollback | Applied to a migrated test database: function removed, constraint restored, original types intact. The "refuse when rows exist" branch was **not** tested. |
| Not tested | Real Paystack traffic, a production-shaped database, the Edge Function in Deno (only its handler logic under Vitest), and concurrent webhook deliveries. |

## 7. Rollback plan

Script: `supabase/rollbacks/20261212180000_record_unapplied_provider_payments.rollback.sql`.

1. Redeploy the previous `paystack-webhook` version (note its version number before deploying; currently 20).
2. Run the rollback script. It drops the new function and restores the original constraint.
3. If any `unapplied_payment` rows exist the script **refuses to run**: they record money received from guests. Operations must resolve and export them first. Never delete them to make the rollback pass.

Leaving the migration in place and rolling back only the Edge Function is also safe: the webhook returns to retry-only behaviour and the unused function and constraint value are harmless.

## 8. Required approval and sequence

Approval needed from the project owner for each production action; none is implied by CI passing or by this document:

1. [ ] Approve a rehearsal on a Supabase branch or restored backup (possible cost) — or explicitly waive it.
2. [ ] Approve applying migration `20261212180000` to production, by the stated method, in an agreed low-traffic window.
3. [ ] Approve redeploying `paystack-webhook` from commit `80d8d7c` (or the merge commit).
4. [ ] Name the person who reviews flagged rows and decides refunds, and the expected turnaround.

Sequence after approval: apply migration, run the checks below, deploy the Edge Function, run the checks again.

**Post-apply checks (read-only):** constraint contains `unapplied_payment` and all previous types; the function exists with `service_role`-only execute; `confirm_booking_payment_webhook` unchanged; `booking_payment_records` row count unchanged; Supabase security advisor shows no new finding.

**Post-deploy checks:** Edge Function version incremented and healthy; a webhook with a bad signature still returns 401. A real end-to-end payment test needs a Paystack **test-mode** key on a non-production target; no live transaction will be made.

## 9. Open decisions for the owner

- Who handles flagged payments, and the refund policy (not built, deliberately).
- Whether partial payments should accumulate (P-02) — separate change.
- How to reconcile migration history between the repo and production before any further migration.
