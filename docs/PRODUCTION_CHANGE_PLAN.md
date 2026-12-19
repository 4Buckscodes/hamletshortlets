# Production Change Plan (nothing here has been applied)

All items require explicit approval. Take a database backup/point-in-time marker first. Verify with read-only queries after each step.

- **CP-01 Caution evidence and refund invariants.** DONE 2026-12-19 on approval: repo `20261201120000` applied (prod version `20261219201009`). Verified: private `caution-evidence` bucket, 3 storage policies, `booking_refund_provider_reference_unique`, `reconcile_booking_payment_record` authenticated-only with pinned search_path. Rollback if needed: drop the new function/policies/index and restore the previous `record_booking_refund` and `transition_caution_deposit` bodies from migration history. Status: PRODUCTION_VERIFIED.
- **CP-02 Share-link throttle.** NOT NEEDED: production already holds the identical function body. Nothing applied. Status: PRODUCTION_VERIFIED (no change).
- **CP-03 Migration history repair.** DONE 2026-12-19 on approval (see DATABASE_MIGRATION_RECONCILIATION.md). 3 versions aligned, 4 rows recorded without executing SQL; verified by read-only query. Status: PRODUCTION_VERIFIED.
- **CP-05 Remaining history drift.** DONE 2026-12-19 on approval: 18 versions renamed, no SQL run; verified by a full history-versus-repo comparison (only the 4 intentional repo-only owner-agent/wayfinder migrations remain unmatched, plus 6 production-only versions now represented by repo files). Status: PRODUCTION_VERIFIED.
- **CP-04 Enable leaked-password protection** in Supabase Auth settings. Status: BLOCKED_EXTERNAL (dashboard).
- **Out of scope:** owner-agent, hybrid snapshot and wayfinder migrations remain unapplied.
