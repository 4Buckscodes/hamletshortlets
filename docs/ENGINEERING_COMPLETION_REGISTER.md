# Engineering Completion Register

Baseline: `origin/main` @ `9a2071413ee0a1bf42370259d01e2fd5b833fefc`, branch `claude/engineering-completion-1797698196`.
Allowed statuses only: NOT_STARTED, IN_PROGRESS, FIXED_NOT_TESTED, LOCALLY_TESTED, ISOLATED_DB_TESTED, PREVIEW_VERIFIED, PRODUCTION_VERIFIED, PRODUCTION_CHANGE_PENDING_APPROVAL, BLOCKED_EXTERNAL, ACCEPTED_EXCEPTION.

| ID | Requirement | Initial finding | Implemented change | Test performed | Evidence | Status |
|----|-------------|-----------------|--------------------|----------------|----------|--------|
| P0-01 | Reproducible baseline | `node_modules` stale (missing `@resvg/resvg-js`): `tsc` 2 errors, 1 vitest failure | `npm ci` only; no repo change | `tsc --noEmit`, `vitest run` (111 files / 790 tests), `npm run build`, eslint | tsc exit 0; 790/790; build exit 0 | LOCALLY_TESTED |
| P0-02 | Dependency audit | `npm audit --omit=dev`: 1 moderate (`satori` <0.67, SVG escaping, fix is a breaking major) | None. Used only for server-side share-flyer rendering from first-party text | audit output reviewed | SECURITY_REVIEW.md S-09 | ACCEPTED_EXCEPTION |
| B-01 | Migration history reconciled | 9 repo migrations have no same-named prod record; 5 prod-only names; 2 timestamp mismatches | `DATABASE_MIGRATION_RECONCILIATION.md` classifies each; no blind `db push` | read-only prod catalogue comparison | RECONCILIATION doc | PRODUCTION_CHANGE_PENDING_APPROVAL |
| B-02 | `admin_payout_guardrails` must never re-run out of order | Older timestamp than applied `payout_integrity_terminal_and_beneficiaries`; re-running would regress `update_payout_status` | Documented as SUPERSEDED, mark applied via `migration repair` only | prod function inspected (read-only) | RECONCILIATION doc | PRODUCTION_CHANGE_PENDING_APPROVAL |
| F-01 | Admin settlements reconcile action works in prod | `app/admin/settlements/page.tsx:167` calls `reconcile_booking_payment_record`, absent in prod (migration `20261201120000` unapplied) | Repo migration already correct and final; application plan written | PGlite migration suite incl. refund/caution tests (790 pass) | PRODUCTION_CHANGE_PLAN CP-01 | PRODUCTION_CHANGE_PENDING_APPROVAL |
| F-02 | Paystack webhook parity | Deployed `paystack-webhook` v22 compared to repo: same verification, binding and unapplied-payment handling | None needed | Source comparison; `handler.test.ts` passes | Remediation log | LOCALLY_TESTED |
| C-01 | SECURITY DEFINER hygiene | 118 definer functions, 0 without fixed `search_path`, 6 anon-executable | Added regression tests: all definer functions pin `search_path`; authenticated-only definer functions must check the caller | `anon_function_surface.test.ts` 4/4 on migrated PGlite | test file | ISOLATED_DB_TESTED |
| C-02 | RLS-without-policy tables | 7 service-only tables, no anon/authenticated grants (verified) | None, intentional defence in depth | prod privilege query | SECURITY_REVIEW S-02 | ACCEPTED_EXCEPTION |
| C-03 | `public_properties` definer view | Advisor ERROR; view owned by dedicated role, no private columns | None; existing confidentiality test guards it | `public_properties_confidentiality` | SECURITY_REVIEW S-03 | ACCEPTED_EXCEPTION |
| C-04 | `pg_net` in `public` | Advisor WARN; execute already restricted | None; relocation deferred | n/a | SECURITY_REVIEW S-04 | ACCEPTED_EXCEPTION |
| C-05 | Leaked-password protection off | Auth setting disabled | Dashboard toggle required | n/a | PRODUCTION_CHANGE_PLAN CP-04 | BLOCKED_EXTERNAL |
| C-06 | `resolve_referral_code` returns `partner_id` to anon | Profile UUID disclosed for valid codes; existing test asserts it | None (contract test depends on it) | n/a | SECURITY_REVIEW S-05 | ACCEPTED_EXCEPTION |
| G-01 | Payout function fingerprint `8b2241e1…` | Prod `update_payout_status` md5 differs under my normalisation; cannot confirm equality with the directive's fingerprint | Not changed | read-only prod body inspection | RECONCILIATION doc | BLOCKED_EXTERNAL |
| G-02 | Owner-agent schema separated from core payout | 4 unapplied migrations (owner agent, hybrid snapshot, wayfinder) | Excluded from the plan; core hardening does not need them | n/a | RECONCILIATION doc | ACCEPTED_EXCEPTION |
| E-01 | One pricing implementation | Retirement of the legacy markup merged earlier (see ADR 0001); guest total is the single payable | Static guard + DB tests already in repo | `fxBufferRetired`, `fx_buffer_retirement` | in suite | ISOLATED_DB_TESTED |
| S-01 | Share-link new-session throttle | Migration `20261219130000` unapplied in prod; `record_share_link_visit` anon-callable and unthrottled | Repo migration final | PGlite share tests | PRODUCTION_CHANGE_PLAN CP-02 | PRODUCTION_CHANGE_PENDING_APPROVAL |
| M-01 | Deployment parity (Vercel vs main) | Production deploys track main (`1838ece6` building at check time); `vercel.json` has no crons | Documented in RELEASE_VERIFICATION | Vercel read-only API | RELEASE_VERIFICATION | IN_PROGRESS |
| M-02 | Env-var inventory | `CRON_SECRET`/`COMMUNICATIONS_DISPATCH_SECRET` and `STAYINGAPI_*` have no code consumer; edge secrets not listable | Inventory by name only | repo grep + Vercel metadata | RELEASE_VERIFICATION | BLOCKED_EXTERNAL |
| N-01 | E2E on current main | Not previously run on this SHA | None needed | Playwright 78 tests, local build | RELEASE_VERIFICATION | LOCALLY_TESTED |
| O-01 | Monitoring/recovery evidence | No evidence gathered | – | – | – | NOT_STARTED |
| K-01 | Private routes not indexed | `robots.ts` disallows account/admin/partner/auth/api paths; `admin`, `account`, `partners`, `auth` layouts set `noindex,nofollow`; sitemap and crawler endpoints covered by e2e `serves crawler endpoints` | None needed | Playwright 78/78 (incl. crawler endpoints) | RELEASE_VERIFICATION | LOCALLY_TESTED |
| J-01 | Frontend/accessibility audit | Only the existing E2E (mobile 390x844 nav and search journeys) exercised; no axe/lighthouse run | – | – | – | NOT_STARTED |
| L-01 | Performance/reliability | Build exit 0; no Lighthouse or load measurements | – | – | – | NOT_STARTED |
| O-02 | Monitoring/recovery evidence | No alerting evidence available through the tools used | – | – | – | NOT_STARTED |
