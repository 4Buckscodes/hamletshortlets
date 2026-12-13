# HAMLET security audit register (working document)

As of 2026-12-13. Branch `security/production-hardening-dec-2026` (PR #239). Production was inspected **read-only**; nothing in production was changed.
Status words: FIXED (on branch, not in production) · TESTED-FAILED (reproduced, no fix yet) · OPEN · ACCEPTED/NO CHANGE · NOT TESTED.

| ID | Area | Finding | Severity | Evidence | Status | Recommended action |
|---|---|---|---|---|---|---|
| H-01 | DB functions | `can_partner_share_property(text, uuid)` let any signed-in user ask about any other account (partner/admin status, shareability). | Medium | Production definition read; PGlite tests added in `security_hardening.test.ts`; mutation-checked | FIXED on branch (migration `20261212170000`); not applied to production | Approve and apply with the PR #239 migrations |
| H-02 | DB functions | `transition_booking_issue` and `revoke_property_assignment` did not require an active account, so suspended admins/partners could act. | Medium | Production definitions read; tests | FIXED on branch (same migration) | As above |
| H-03 | DB functions | Suspected: `transition_booking` lets suspended admins act. | — | `has_role()` already requires `account_status = 'active'`; behavioural test pins it | NO CHANGE NEEDED (false positive) | None |
| P-01 | Payments | Verified Paystack payments the database refuses (late, cancelled, double) leave no record; guest charged, nothing in the ledger. | Medium | Production function read; 8 DB + 5 handler tests; 4 mutation checks | FIXED on branch (migration `20261212180000` + webhook); proposal in `docs/production-change-proposals/` | Owner approval, rehearsal, apply, then deploy webhook |
| P-02 | Payments | Part-payments are judged one at a time and never add up to a confirmation. | Low | Code review of `confirm_booking_payment_webhook` | OPEN | Business decision |
| P-03 | Payments | Webhook returns raw database error text; checkout start returns raw database error text. | Low | Code review | OPEN | Return generic messages, log detail |
| P-04 | Payments | Payment reference is not bound to the booking at checkout start; a third party could pay for someone's booking via Paystack's public checkout. | Low | Code review | OPEN | Store the reference at init and require a match |
| P-05 | Payments | Webhook signature path had no tests. | Medium | 12 tests added; breaking the signature or status guard fails them | FIXED on branch | None |
| F-01 | Public RPC | `record_share_link_visit` is anonymous and unbounded: rotating session and idempotency keys creates unlimited rows. | Medium (abuse / storage growth) | **Reproduced**: 150 anonymous calls produced 150 events and 150 attribution sessions | TESTED-FAILED, not fixed | Add a per-link/per-hour cap (value to be chosen by the owner); mirror the throttle already used by `submit_property_enquiry` |
| F-02 | Attribution | `bind_share_attribution_to_guest` lets a signed-in user claim any unbound session whose key they know; no active-account check. | Low | Definition read; keys are random 12–128 chars so guessing is impractical | OPEN | Add `is_account_active()`; accept otherwise |
| F-03 | Booking | `request_payment_extension` has no active-account check. | Low | Definition guards read | OPEN | Add `is_account_active()` |
| F-04 | Release | Production migration history differs from the repo: missing at least owner-agent-deal, hybrid-snapshot, admin-payout-guardrail and caution-evidence migrations; applied versions have different timestamps. | High (operational) | `list_migrations` vs repo; production ledger CHECK lacks `owner_agent_deal_commission` | OPEN | Decide how to reconcile before applying more migrations; never use `db push` blindly |
| F-05 | Extensions | `anon` has `USAGE` on the `net` schema (pg_net) in production. | Medium | Catalog query | FIXED on branch (`20261212160000`); not applied | Approve and apply |
| F-06 | Views | `public_properties` is owned by `postgres` (bypasses RLS). | Medium | Catalog query | FIXED on branch (`20261212150000`); not applied | Approve and apply |
| F-07 | Repo | `main` has no branch protection; a green CI run is not enforced before merge. | Medium | GitHub API: "Branch not protected" | OPEN | Enable required checks and review |
| F-08 | Edge Functions | Deployed `paystack-webhook` source cannot be compared with the repo (no source hash). | Medium | `list_edge_functions` | OPEN | Redeploy from the reviewed commit, with approval |
| F-09 | Auth | Leaked-password protection was reported disabled (paid plan). | Low | From the handover brief; not re-verified | NOT TESTED | Do not claim enabled |
| F-10 | Data | Live partners can change the nightly rate of an approved listing with no re-review. | Info | `update_live_property_details` guards read | ACCEPTED pending owner decision | Confirm this is intended |

## SECURITY DEFINER review coverage (65 functions callable by signed-in users, plus 5 public)

- **Read in full or guard-by-guard (about 38):** the share-link and eligibility set, all admin/money functions (`authorize_admin_email`, `grant_property_assignment`, `reconcile_ledger_entry`, `record_booking_refund`, `record_ledger_adjustment`, `update_payout_status`, `upsert_exchange_rate_config`, `review_guest_identity`, `transition_caution_deposit`, `decide_payment_extension`, `get_admin_directory`), the self-service writers (`join_partner_network`, `submit_guest_identity`, `update_own_profile`, `refresh_booking_fx_quote`, `claim_oauth_signup_referral`, `bind_share_attribution_to_guest`, `record_share_link_visit`, `ensure_my_referral_code`), and the property-management writers (availability blocks, publication pause, sharing permission, live details, video, issue reporting/evidence, feedback).
- **Triaged by catalogue only (about 27):** the partner application/property review and resubmission functions, account-status setters, network-status setter, external-booking functions, referral-dispute resolver, helper predicates (`has_role`, `is_account_active`, `can_manage_property`, `can_submit_partner_property`), the `get_my_*` readers and the public readers. All contain a user-id or role check except the intentionally public ones; their bodies have **not** been read.
- All 101 definer functions pin `search_path`. All 29 public tables have RLS enabled.
- Production catalogue facts above reflect production **before** PR #239 is applied.

## Not yet audited

Auth settings, storage policies and buckets, cron jobs and their secrets, RLS on the four tables with no policies, default privileges, the RayProp and Resend integrations, DB indexes (42 unindexed foreign keys), Next.js app security (headers/CSP, redirects, uploads, cookies, dependencies, secret scan), browser regression, backup restore test.
