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

### Remaining mismatch (not repaired; needs a decision)
Of the rows from `20261120` onward, 19 more migrations exist in production under the same name but a different timestamp from the repo file (they were applied through the dashboard/API at apply time), plus 5 production-only names with no repo file: `restrict_payout_verified_lookup`, `revert_restrict_payout_verified_lookup`, `harden_public_enquiry_and_share_visit_limits`, `rayprop_assign_requires_membership`, `rayprop_assign_requires_membership_restore`. Until those are aligned, `supabase db push` still reports history drift. Aligning them is more rows than the approved CP-03 scope, so it was not done. Proposed CP-05: rename the 19 versions to the repo timestamps (metadata only) and either mark the 5 production-only names as reverted or add repo stubs for them.
