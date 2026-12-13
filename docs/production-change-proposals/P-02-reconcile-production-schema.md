# P-02: Bring the production database up to the repository, then apply the security migrations

**Status:** PROPOSED. Nothing in this document has been applied. Requires explicit approval at each gate below.
**Production project:** `jopnnevqnwrpldrojmdu` (Postgres 17, eu-west-1)
**Related findings:** F-04 (drift), F-05, F-06, H-01, H-02, P-01, D-01

## 1. Why

PR #239 is merged, but the six security migrations cannot be applied to production on their own. A pre-check showed the first one grants access to five `properties` columns production does not have (`city`, `public_location_summary`, `public_landmarks`, `location_accuracy`, `wayfinder_status`). They come from the Wayfinder migration, which production never received.

Comparing production's migration history with the repository, by name:

| | |
|---|---|
| Applied in production and in the repo (matched by name, timestamps differ) | 60 |
| Applied in production, not in the repo | `restrict_payout_verified_lookup` and `revert_restrict_payout_verified_lookup` (a pair that cancels out) |
| In the repo, **missing from production** | **12**, listed below |

## 2. Exact change (12 migrations, in this order)

Prerequisites (feature migrations, 6):

| # | Migration | What it does |
|---|---|---|
| 1 | `20261024180000_hamlet_wayfinder_arrival_guidance` | Adds Wayfinder columns on `properties`, `bookings`, `booking_issues`; 6 new tables (guides, waypoints, steps, **secrets**, verifications, events) with RLS; 7 functions |
| 2 | `20261130140000_owner_agent_deal_offers` | Owner/agent deal offers; `accept_owner_agent_deal_offer` |
| 3 | `20261130143000_hybrid_booking_commercial_snapshot` | Commercial snapshot on bookings; redefines `record_ledger_adjustment`; adds payout functions; widens the ledger type CHECK |
| 4 | `20261130150000_admin_payout_guardrails` | Redefines `update_payout_status` |
| 5 | `20261130210000_restore_owner_agent_deal_offer_api_grants` | Grants only |
| 6 | `20261201120000_caution_evidence_and_refund_invariants` | Redefines `record_booking_refund`, `transition_caution_deposit`, adds `reconcile_booking_payment_record`; creates the `caution-evidence` storage bucket |

Security migrations (6, all in PR #239):

| # | Migration | Audit IDs |
|---|---|---|
| 7 | `20261212150000_harden_public_properties_view_owner` | F-06 (view owner) |
| 8 | `20261212153000_restrict_global_booking_expiry_and_payout_probe` | restricts `expire_overdue_bookings` and the payout probe |
| 9 | `20261212160000_restrict_pg_net_to_trusted_roles` | F-05 |
| 10 | `20261212170000_harden_partner_share_oracle_and_suspended_actors` | H-01, H-02 |
| 11 | `20261212180000_record_unapplied_provider_payments` | P-01 (webhook redeploy needed separately) |
| 12 | `20261212190000_restrict_commission_reversal_helper` | D-01 (production is already restricted; no-op in effect) |

## 3. Reason and benefit

- Production's schema matches what the deployed code and the test suite assume.
- The public listing view stops running as the `postgres` superuser; `anon` loses access to `net`; the partner-share oracle and the suspended-actor gaps close.
- Removes the drift that makes every future migration risky.

## 4. Impact and risk

- **Business behaviour changes** from migrations 2 to 6 (owner-agent deals, commercial snapshot, payout guardrails, caution evidence and refund invariants). These are existing, reviewed, tested repo features that production does not have yet. **Please confirm you want these features live.** If not, migrations 7 to 12 need a trimmed variant, which I would write and test separately.
- **Wayfinder** adds a table of access secrets (gate codes). Its RLS must be re-tested on the real database before any partner can use it (checklist item G4).
- **Out-of-order application.** Migration 1 is dated before migrations production already has. None of its functions or the other five migrations' functions are redefined by any later migration in the repo, so older definitions will not overwrite newer ones. This was checked by name, not only assumed.
- **Data exposure now is small.** Production has 5 bookings, all cancelled, 0 payment records and 2 approved listings. This is the lowest-risk moment this will ever have.
- **History table.** `apply_migration` records new timestamps, so production history and repo filenames will still differ. Decide after the apply whether to repair the history table (a separate approval).

## 5. Dependencies

- Webhook redeploy for P-01 (`paystack-webhook` function), after migration 11. Until then the flagged-payment path stays off and behaviour is unchanged.
- `20261212150000` needs the Wayfinder columns (migration 1).
- Supabase point-in-time recovery or a manual backup before starting (see gate G0).

## 6. Validation evidence so far

- CI on the final branch head `261e7f1`: all jobs green, including the isolated Supabase database tests (all 72 migrations from scratch, and 652 tests).
- **Rehearsal (this session):** a test database was built from the 60 migrations production already has, then the 12 pending ones were applied in the order above. All 12 applied without error.
- **Not yet done:** a rehearsal on a copy of the real production schema. The in-memory rehearsal matches production by migration name, not by byte-for-byte schema, and production has a few out-of-band changes (for example the restricted `reverse_booking_commissions_and_referrals`). A Supabase branch or restored copy would close that gap; creating one may cost money and needs your approval.

## 7. Gates and checks

| Gate | Action | Pass condition |
|---|---|---|
| G0 | Confirm a restorable backup exists (PITR or on-demand backup) and record the time | Backup visible in the dashboard |
| G1 | Optional: rehearse on a Supabase branch of production | All 12 apply; test suite passes against it |
| G2 | Apply migrations 1 to 6 one at a time. After each: advisor run, row counts on bookings, payment records and properties unchanged (5 / 0 / current), the public site still lists the 2 approved stays | No error; no counts change; advisors show no new ERROR |
| G3 | Apply 7 to 12 one at a time. After 7: `public_properties` owner is `hamlet_public_view_owner`, view returns the same 2 rows, anonymous read of `properties` still denied. After 9: the next cron tick returns HTTP 200 in `net._http_response`. After 10: signed-in non-admin asking about another user gets false from `can_partner_share_property` | Each check passes |
| G4 | Re-run RLS and grant checks on the new Wayfinder tables as `anon` and a signed-in guest | `anon` and unrelated users see nothing in secrets |
| G5 | Redeploy `paystack-webhook` (separate approval) | Signature tests pass; forged request returns 401 |
| G6 | Advisors and the audit register updated with after-state | Register shows FIXED with evidence |

## 8. Rollback

- Each security migration (10, 11, 12) has a tested rollback file in `supabase/rollbacks/`. For migrations 7 to 9, the rollback is: give the view back to `postgres`, re-grant `net` usage to `anon`, drop the helper roles. I will write and test those rollback files before applying.
- Migrations 1 to 6 are additive (new tables and columns) except the function redefinitions (3, 4, 6). Before applying, I will save the current production definitions of `record_ledger_adjustment`, `update_payout_status`, `record_booking_refund` and `transition_caution_deposit` so they can be restored.
- A failed migration rolls back its own transaction. The whole sequence stops at the first failure.
- Last resort: restore from the G0 backup (loses anything written after it; with 0 payments and 5 cancelled bookings, the loss risk is currently minimal).

## 9. Approvals required

1. Yes or no on bringing the six feature migrations (1 to 6) live, since they change business behaviour.
2. Approval to take or confirm the backup (G0) and, optionally, to create a Supabase branch for G1 (possible cost).
3. Approval to apply migrations to production at G2 and G3, one at a time.
4. Separate approval for the webhook redeploy (G5).
5. Decision on repairing the migration history table afterwards.

## 10. Open questions for the owner

- Are owner-agent deals, payout guardrails, caution evidence and the Wayfinder arrival guides meant to be live now?
- Is it acceptable that production history and repo filenames keep different timestamps?
