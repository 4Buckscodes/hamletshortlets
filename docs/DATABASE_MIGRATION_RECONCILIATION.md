# Database Migration Reconciliation

Production project `jopnnevqnwrpldrojmdu`; repo has 83 migration files at 9a20714. Method: compare migration names (timestamps stripped) and then schema effects. A migration record is not proof of effect, nor is a missing record proof of absence. **Do not run `supabase db push --include-all`.**

## Repo-only migrations
| Repo file | Prod state | Action |
|-----------|-----------|--------|
| `20261130150000_admin_payout_guardrails` | SUPERSEDED. Prod `update_payout_status` comes from the later applied `payout_integrity_terminal_and_beneficiaries`. Re-running would install a weaker older version | `migration repair --status applied`; never execute |
| `20261201120000_caution_evidence_and_refund_invariants` | APPLIED to production on approval (CP-01), recorded as version `20261219201009`; verified read-only | Repair the version to `20261201120000` for history parity |
| `20261219130000_share_link_visit_new_session_throttle` | Effect present: prod function body is identical to the repo file (it was patched directly as `harden_public_enquiry_and_share_visit_limits`). An earlier version of this table wrongly said unapplied | Repair as applied; do not re-run |
| `20261219120000_provider_listings_position_index` | Effect present (`provider_listings_provider_position_idx`) | Repair as applied |
| `20261212190000_restrict_commission_reversal_helper` | Effect present (service_role only) | Repair as applied |
| `20261130140000_owner_agent_deal_offers`, `20261130143000_hybrid_booking_commercial_snapshot`, `20261130210000_restore_owner_agent_deal_offer_api_grants`, `20261024180000_hamlet_wayfinder_arrival_guidance` | Not applied; owner-agent/wayfinder feature unfinished | Leave unapplied. Not a dependency of core payout hardening |

## Timestamp mismatches (same name, different version)
- `retire_fx_buffer`: repo `20261219140000`, prod `20261219103300`.
- `partner_share_activity_daily`: repo `20261219145000`, prod `20261219105721`.
Resolve with `supabase migration repair` so history matches; no SQL is re-run.

## Prod-only names to match to repo files
`harden_public_enquiry_and_share_visit_limits`, `rayprop_assign_requires_membership`, `rayprop_assign_requires_membership_restore`, `restrict_payout_verified_lookup`, `revert_restrict_payout_verified_lookup` (the last two cancel each other), and `rayprop_partner_workspace` recorded twice. Their effects need a function-body comparison before repair.

## Payout function fingerprint
The directive's fingerprint `8b2241e10d59d63b3b3a20c367c07ce1` could not be matched: my md5 of prod `update_payout_status` is `39bb859bc1207eb9c357e5b75d023b85` (10552 chars), and the normalisation used for the directive's value is unknown. Needs the original normalisation from the owner (BLOCKED_EXTERNAL); the function body itself matches the intent of `payout_integrity_terminal_and_beneficiaries`.

## History repair executed 2026-12-19 (CP-03, approved)
Method: direct edits to `supabase_migrations.schema_migrations` (the Supabase CLI is not available in this environment; this is the same table `supabase migration repair` writes). No migration SQL was run. One transaction.

| Change | Before | After |
|--------|--------|-------|
| Version aligned to repo | `20261219103300 retire_fx_buffer` | `20261219140000` |
| Version aligned to repo | `20261219105721 partner_share_activity_daily` | `20261219145000` |
| Version aligned to repo | `20261219201009 caution_evidence_and_refund_invariants` | `20261201120000` |
| Recorded, not executed (superseded) | none | `20261130150000 admin_payout_guardrails` |
| Recorded, not executed (effect present) | none | `20261219120000 provider_listings_position_index`, `20261212190000 restrict_commission_reversal_helper` |
| Recorded, not executed (identical body in prod) | none | `20261219130000 share_link_visit_new_session_throttle` |

Rollback: reverse the three version updates and delete the four inserted rows (statements text says "history repair").

### CP-05 executed 2026-12-19 (approved): remaining history alignment
Same method as CP-03 (history-table edits only; no migration SQL run; one transaction). 18 production versions were renamed to the repo filename timestamps (name-guarded updates): external_provider_booking_requests, provider_listing_cache, throttle_property_enquiries, guest_identity_documents, guest_identity_name_dob, update_live_property_details, rayprop_booking_notification_outbox, paystack_checkout_reference_binding, payout_integrity_terminal_and_beneficiaries, rayprop_partner_workspace (first record), record_unapplied_provider_payments, harden_partner_share_oracle_and_suspended_actors, restrict_global_booking_expiry_and_payout_probe, restrict_pg_net_to_trusted_roles, restrict_lagos_pilot_helper_execute, property_location_consistency_guard, harden_public_properties_view_owner, readonly_share_link_resolver. Rollback: set each version back to its old value (table below).

| Name | Old production version | New version (repo) |
|---|---|---|
| external_provider_booking_requests | 20261205003100 | 20261204192000 |
| provider_listing_cache | 20261205055155 | 20261205120000 |
| throttle_property_enquiries | 20261208055946 | 20261208100000 |
| guest_identity_documents | 20261208134750 | 20261208120000 |
| guest_identity_name_dob | 20261209025940 | 20261209100000 |
| update_live_property_details | 20261210073050 | 20261210100000 |
| rayprop_booking_notification_outbox | 20261217182520 | 20261217150000 |
| paystack_checkout_reference_binding | 20261218065620 | 20261218110000 |
| payout_integrity_terminal_and_beneficiaries | 20261218070001 | 20261218100000 |
| rayprop_partner_workspace | 20261218163546 | 20261218120000 |
| record_unapplied_provider_payments | 20261218164313 | 20261212180000 |
| harden_partner_share_oracle_and_suspended_actors | 20261218164347 | 20261212170000 |
| restrict_global_booking_expiry_and_payout_probe | 20261218164358 | 20261212153000 |
| restrict_pg_net_to_trusted_roles | 20261218164405 | 20261212160000 |
| restrict_lagos_pilot_helper_execute | 20261218182425 | 20261113130000 |
| property_location_consistency_guard | 20261218182617 | 20261201190000 |
| harden_public_properties_view_owner | 20261218202322 | 20261212150000 |
| readonly_share_link_resolver | 20261218202710 | 20261219100000 |

Result: every production history version except six now has a repo file. The six production-only versions were given repo files:
- `20261218080516 harden_public_enquiry_and_share_visit_limits`: a real migration holding production's current `submit_property_enquiry` body (stricter email check, 20/10 min per-property and 300/10 min site-wide anonymous caps, namespaced idempotency keys). Verified: the repo-built function hash equals production's. On production the migration is already effective, so it is not re-run.
- Five comment-only placeholders (`select 1`): `20261208064311` and `20261208064635` (a restrict and its revert, net none), `20261218171606`, `20261218175310`, `20261218183118` (RayProp assignment changes).

Repo-only versions still absent from production, intentionally: the four owner-agent / hybrid-snapshot / wayfinder migrations.

### B-04 Function-level drift between production and a repo-built database (classified)
Method: whitespace-normalised bodies of all public functions were hashed in production and in a database built from all repo migrations; the 11 that differed (apart from `submit_property_enquiry`, now fixed, and owner-agent functions that exist only in the repo) were then compared line by line (each non-blank line trimmed, whitespace collapsed, hashed, aligned with a sequence diff).

| Function | Finding | Class |
|---|---|---|
| `bind_paystack_checkout_reference`, `can_partner_share_property`, `claim_oauth_signup_referral`, `create_external_booking_request`, `enqueue_property_lifecycle_emails`, `reverse_booking_commissions_and_referrals`, `set_partner_property_video`, `submit_partner_property`, `transition_booking` | The only differences are whole-line SQL comments present in the repo file and absent from production's stored body (production applied the statements with comments stripped) | COMMENT-ONLY, no behaviour change |
| `transition_booking_issue` | One line: repo `null; -- authorised across all issues`, production `null;` | COMMENT-ONLY |
| `admin_assign_provider_partner` | Production wraps the membership test in an extra pair of parentheses: `and (exists (select 1 from partner_network_memberships ... status = 'active'));` versus the repo's `and exists (...)`. Same condition, so both require an active Partner Network membership | EQUIVALENT (formatting residue of the production-only RayProp membership change and its restore) |

Conclusion: no behavioural drift in public functions remains. Not compared: table definitions, constraints, indexes, RLS policies, grants, triggers and storage policies. A schema-level comparison would need the Supabase CLI (`db diff`) or a catalogue export and is listed as future work.


### B-05 Schema-level parity between production and a repo-built database
Method (read-only on production, aggregate hashes only, no row data): for every public table and view, six-character md5 hashes of the columns (type, nullability, default, identity), constraints, indexes, policies, triggers, anon/authenticated/service_role grants and RLS flags were computed in production and in a database built from all repo migrations. Repo hashes were sent to production as a values list so only mismatches came back.

Artefact found and removed: the first pass flagged almost every table on constraints. The test engine (newer Postgres) lists NOT NULL as constraint rows, production does not. After excluding NOT NULL rows the artefact disappeared (verified on `profiles` and `admin_audit_log`, where all real constraints matched text for text).

Result after the correction:

| Relation | Differing facets | Cause |
|---|---|---|
| 32 relations, including `profiles`, `property_enquiries`, `property_share_events` | none | identical on all seven facets |
| `bookings` | columns, constraints, triggers | unapplied `20261130143000_hybrid_booking_commercial_snapshot` (snapshot columns, constraints and `z9_apply_owner_agent_deal_to_booking` / immutability triggers) and the wayfinder alter |
| `booking_payment_records` | constraints, indexes, triggers | unapplied hybrid-snapshot migration (owner-agent deal triggers and `booking_payment_records_owner_agent_deal_once_idx`) |
| `booking_issues` | columns, constraints, indexes | unapplied `20261024180000_hamlet_wayfinder_arrival_guidance` (arrival columns, `booking_issues_arrival_type_idx`) |
| `properties` | columns, constraints, indexes | unapplied wayfinder migration (`properties_wayfinder_status_idx` and status columns) |
| `owner_agent_deal_offers`, six `property_wayfinder_*` / `wayfinder_events` tables | repo only | unapplied owner-agent and wayfinder migrations |

Policies, grants and RLS flags: zero differences on any relation present in both. No production-only relation exists.

Attribution of the four differing tables to the unapplied migrations is by the objects those files create or alter (checked in the migration text); the individual column and constraint names were not diffed one by one. Conclusion: no unexplained schema drift. Applying those four migrations remains a separate production decision and is not requested here.
