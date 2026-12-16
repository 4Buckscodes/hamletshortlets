# Stage 5 — Legal, monitoring and disaster recovery

Status: operational runbook template started. Legal approval, alert wiring and restore rehearsal remain unverified.

## Business/legal approval register

| Policy | Required decision/evidence | Owner |
|---|---|---|
| Terms of service | Approved version, effective date and acceptance capture | Business owner + legal adviser |
| Privacy notice | Data categories, purposes, processors, retention and rights | Business owner + legal adviser |
| Cancellation/refund | Guest-facing rules, deadlines and exception handling | Business owner |
| Guest protection | Disputes, property mismatch, safety incidents and escalation | Operations |
| Provider terms | Owner obligations, availability, accuracy and payout terms | Operations + legal adviser |
| Fees | Clear guest-facing breakdown and referral/commission treatment | Business owner |
| Retention/deletion | Account deletion, identity evidence retention and legal holds | Business owner + legal adviser |

**Commercial decision blocker:** historical discussion referenced a 3% platform fee; the current release-readiness document records a 20% guest service-fee model. Confirm the authoritative model and approved allocation before checkout is certified. This document does not decide it.

## Monitoring and alerting

Minimum signals:
- Booking creation and booking-expiry failures.
- Paystack webhook signature failures, processing errors, duplicate events and unapplied payments.
- Ledger-to-provider reconciliation variance.
- RayProp sync freshness, failure and partial-run count.
- Resend outbox backlog and repeated delivery failures.
- Supabase/API 5xx rate and latency.
- Cron last-success timestamps.
- Storage upload failures and privileged guest-ID views.

Alerts must identify an owner, severity, response window and runbook. Never place secret values, payment card data or identity-document contents in logs.

## Backup and recovery rehearsal

Record:
- Backup type, schedule, retention and encryption.
- Recovery point objective (RPO) and recovery time objective (RTO).
- Restore destination isolated from production.
- Database restore result and migration consistency.
- Storage object recovery result.
- Auth/configuration recovery steps.
- Application redeployment and smoke-test results.
- Reconciliation steps for payments received during the recovery window.

No successful restore may be claimed until a controlled rehearsal has completed and evidence is attached.

## Incident response

1. Triage severity and assign incident lead.
2. Protect guests and prevent additional unsafe bookings/charges.
3. Preserve logs and relevant audit records.
4. Disable only the affected workflow using documented controls.
5. Reconcile payment provider events against HAMLET ledger.
6. Communicate with affected guests/owners through approved channels.
7. Restore service from a verified build/backup.
8. Record timeline, root cause, remediation and follow-up actions.
