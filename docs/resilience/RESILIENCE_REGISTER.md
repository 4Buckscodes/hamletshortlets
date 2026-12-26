# Resilience register

Living document. Last reviewed 23 December 2026; R-10 updated 26 December 2026.

**This file is public**, so it lists kinds of risk and the controls for them. Current live exposure, named accounts and
sensitive evidence are in the owner's private register.

Status words: *Open*, *Implemented* (code exists), *Tested* (proved outside production), *Deployed*,
*Production-verified*, *Accepted*. **Only a production-verified control closes a risk.** "Owner to name" means nobody is
responsible yet, which is itself a risk.

| ID | Risk | Severity | Likelihood | Business impact | Current controls | Recommended next step | Responsible | Evidence | Remaining exposure | Recovery | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R-01 | Database lost or corrupted with no usable copy | Critical | Medium | Bookings, partners and payment records gone | Encrypted backup scripts, off-site upload, restore drill | Owner completes setup; then restore a real backup into an isolated project | Owner to name | Synthetic drill 15 of 15 checks (PostgreSQL 16, 23 Dec 2026) | Full, until a real backup has been restored | [Backup and restore](BACKUP_AND_RESTORE.md) | Tested |
| R-02 | One person holds the only access to a critical account | Critical | Medium | HAMLET locked out of its own systems | Access policy written | Second holder and two-step verification on every critical account | Owner | None yet | Private register | [Access and continuity](ACCESS_AND_CONTINUITY.md) | Open |
| R-03 | An administrator account is taken over | Critical | Medium | Customer data, payouts and listings exposed | Database role checks, suspension, audit table | Two-step verification for admins; split admin into operations, finance and super-admin | Owner | Role tests in `supabase/tests` | Private register | [Emergencies](ACCESS_AND_CONTINUITY.md#emergencies) | Open |
| R-04 | A guest pays but HAMLET never records it | High | Medium | Guest charged without a booking | Signed, idempotent webhook; unapplied payments recorded; read-only reconciliation tool | Run daily once live payments start | Owner to name | Unit and database tests; never run on live data | Medium | [Payment reconciliation](PAYMENT_RECONCILIATION.md) | Tested |
| R-05 | Paystack unavailable or account frozen | High | Low | No new payments | Clear failure at checkout; bookings unaffected | Open a second provider account; agree a bank-transfer stopgap | Owner | None yet | High | [Dependency register](DEPENDENCY_REGISTER.md) | Open |
| R-06 | Hosting or database provider suspends the account, or a plan limit is reached | High | Medium | Site or bookings stop | Standard Postgres and Node; rollback guide | Confirm plans permit commercial use and leave headroom; review usage monthly | Owner | Plan review, 23 Dec 2026 | High | [Deployment and rollback](../DEPLOYMENT_AND_ROLLBACK.md) | Open |
| R-07 | Scheduler log grows without limit and fills the database | High | High | Database becomes read-only | Daily clean-up script | Scheduled in production 2026-12-23 with owner approval. Confirm the first run (02:23 UTC, 2026-12-24) using the checks in `supabase/operations/schedule-cron-log-retention.sql` | Owner approved | `cron_log_retention.test.ts` | Low once the first run is confirmed | Script header has the rollback | Deployed, first run not yet verified |
| R-08 | Site is down and nobody notices | High | Medium | Lost bookings | `/api/health`, uptime workflow that opens an issue | Merge, set `UPTIME_ENABLED`, add one outside monitor | Owner to name | Tests and local run in all three states | Full until switched on. Email queue, webhook and job failures are not monitored | [Monitoring](MONITORING.md) | Tested |
| R-09 | RayProp fails or ends the relationship | Medium | Medium | Partner stays disappear | HAMLET listings stored separately; malformed or slow answers cannot break or hold up pages for more than 5 s | Obtain written data-use and exit terms; grow own supply | Owner | `marketplaceIndependence.test.ts` | Most of the visible catalogue is partner supply | None needed for own listings | Tested |
| R-10 | Unreviewed code reaches production | High | Medium | Outage or security hole | CI: lint, tests, build, browser tests, secret scan; `main` requires a pull request and the main CI check | Confirm a pull request with a failing check cannot be merged; require a second reviewer once there is one | Owner | GitHub ruleset "Protect main" active, 26 Dec 2026 | Medium: no second reviewer, and merges go live automatically | Vercel instant rollback | Deployed |
| R-11 | A secret is committed to this public repository | High | Medium | Account takeover | Secret scan on each pull request; `.env*` ignored | Turn on GitHub secret scanning with push protection | Owner | `scan-secrets.test.ts`; repository scan clean | Low | Rotate at once: [table](ACCESS_AND_CONTINUITY.md#rotating-a-credential) | Tested |
| R-12 | Domain expires or is hijacked | Critical | Low | Site and email lost | DNS is held separately from hosting | Confirm registrar, auto-renew, transfer lock, second holder | Owner | None yet | Private register | Registrar support | Open |
| R-13 | Email provider fails | Medium | Medium | Guests and partners miss messages | Messages queued in the database with retries | Alert on a growing queue; document a second provider | Owner to name | Dispatcher tests | Medium | Replay the queue after review | Open |
| R-14 | Database changes drift between repository and production | High | Medium | A recovery rebuild differs from production | Reconciliation document, release checklist | Compare before each release; keep using single reviewed migrations | Engineer | [Reconciliation](../production-readiness/MIGRATION_RECONCILIATION.md) | Medium | Restore from backup, not only from migrations | Accepted |
| R-15 | No separation of duties over payouts and refunds | High | Low now, rises with staff | Fraud or costly mistakes | Payout rules in the database; audit table; transfers happen outside the app | Manual two-person rule now; two-person approval in the app before hiring finance staff | Owner | Payout tests | Private register | Audit log and bank recall | Open |
| R-16 | Personal data kept longer than needed or exposed | High | Medium | Harm to guests; legal penalty | Private bucket for identity documents, access rules | Approve retention periods; log each view of an identity document | Owner and legal adviser | Security review | Medium | [Emergencies](ACCESS_AND_CONTINUITY.md#emergencies) | Open |
| R-17 | Customer messages reach an outside AI assistant with personal details, or wait unanswered | Medium | Medium | Harm to a guest; privacy complaint; lost booking | Nothing is sent automatically; details removed before copying and checked by a person; admin-only access; alert to operations; erase button | Owner approves release, names who answers messages, and sets how long they are kept | Owner to name | `team_messages_boardroom.test.ts`, `boardroom.test.ts` | Medium: the cleaner is best effort, and no automatic deletion exists | [Muse team guide](../muse-team/README.md) | Tested |

## Failure questions for each critical feature

| Question | Bookings | Payments | Own listings | Partner stays | Sign-in |
|---|---|---|---|---|---|
| Provider disappears? | Stop until the database is restored | Stop; bookings kept | Stop with the database | Disappear; the rest works | Stop with the database |
| Can HAMLET continue? | By phone and WhatsApp, recorded later | By bank transfer, recorded by an admin | Cached pages for a short time | Yes | No |
| Data corrupted? | Restore, then compare with email records | Paystack's own records are the second source | Restore; photos are in the storage backup | Next sync rebuilds them | Restore |
| Price change? | Export and move | Second provider | Export and move | Drop the provider | Export and move |
| Person unavailable? | Second account holder (R-02) | Second account holder (R-02) | Second admin | Not affected | Second account holder (R-02) |

## How to update this file
Change a status only with evidence: a test name, a drill date or a production check. Add new risks at the next number;
never reuse a number. Do not describe how to exploit an open weakness here.
