# Production Change Plan (nothing here has been applied)

All items require explicit approval. Take a database backup/point-in-time marker first. Verify with read-only queries after each step.

- **CP-01 Caution evidence and refund invariants.** DONE 2026-12-19 on approval: repo `20261201120000` applied (prod version `20261219201009`). Verified: private `caution-evidence` bucket, 3 storage policies, `booking_refund_provider_reference_unique`, `reconcile_booking_payment_record` authenticated-only with pinned search_path. Rollback if needed: drop the new function/policies/index and restore the previous `record_booking_refund` and `transition_caution_deposit` bodies from migration history. Status: PRODUCTION_VERIFIED.
- **CP-02 Share-link throttle.** NOT NEEDED: production already holds the identical function body. Nothing applied. Status: PRODUCTION_VERIFIED (no change).
- **CP-03 Migration history repair** (no SQL executed): mark `admin_payout_guardrails`, `provider_listings_position_index`, `restrict_commission_reversal_helper` applied; align `retire_fx_buffer`, `partner_share_activity_daily`, `caution_evidence_and_refund_invariants` and the throttle migration versions. Status: PRODUCTION_CHANGE_PENDING_APPROVAL.
- **CP-04 Enable leaked-password protection** in Supabase Auth settings. Status: BLOCKED_EXTERNAL (dashboard).
- **Out of scope:** owner-agent, hybrid snapshot and wayfinder migrations remain unapplied.
