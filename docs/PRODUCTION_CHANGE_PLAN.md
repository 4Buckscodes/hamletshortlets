# Production Change Plan (nothing here has been applied)

All items require explicit approval. Take a database backup/point-in-time marker first. Verify with read-only queries after each step.

- **CP-01 Caution evidence and refund invariants.** Apply repo `20261201120000_caution_evidence_and_refund_invariants.sql` via the migration tool. Verify: bucket `caution-evidence` exists, `reconcile_booking_payment_record(uuid,text,text)` exists and is not anon-executable, index `booking_refund_provider_reference_unique` exists (pre-check for duplicate refund references, otherwise index creation fails). Rollback: restore previous function bodies from the version-control history; drop the new function and bucket if empty. Status: PRODUCTION_CHANGE_PENDING_APPROVAL.
- **CP-02 Share-link new-session throttle.** Apply `20261219130000_share_link_visit_new_session_throttle.sql`. Verify `record_share_link_visit` body contains the new_session throttle and anon grants unchanged. Status: PRODUCTION_CHANGE_PENDING_APPROVAL.
- **CP-03 Migration history repair** (no SQL executed): mark `admin_payout_guardrails`, `provider_listings_position_index`, `restrict_commission_reversal_helper` applied; align `retire_fx_buffer` and `partner_share_activity_daily` versions. Status: PRODUCTION_CHANGE_PENDING_APPROVAL.
- **CP-04 Enable leaked-password protection** in Supabase Auth settings. Status: BLOCKED_EXTERNAL (dashboard).
- **Out of scope:** owner-agent, hybrid snapshot and wayfinder migrations remain unapplied.
