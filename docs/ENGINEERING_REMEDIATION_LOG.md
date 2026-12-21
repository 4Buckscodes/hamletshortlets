# Engineering Remediation Log

Branch `claude/engineering-completion-1797698196` from `origin/main` 9a20714. Production access was read-only (catalogue and aggregate queries, no PII).

## 2026-12-19
1. Created dedicated branch; worktree clean; old branch `claude/sleepy-fermi-ixbr4g` left untouched (squash-merged).
2. Baseline: stale `node_modules` caused 2 `tsc` errors and 1 test failure; fixed by `npm ci` (no repo change). After: tsc 0, vitest 790/790, build exit 0, `npm audit --omit=dev` 1 moderate (satori).
3. Read-only production inspection: migrations, definer inventory, advisors, `public_properties` columns and grants, payout function bodies, edge function list.
4. Compared deployed `paystack-webhook` v22 with the repo handler: same signature check, checkout-reference binding, NGN-only, and unapplied-payment recording.
5. Added two regression tests to `supabase/tests/anon_function_surface.test.ts` (definer `search_path` pinning; authenticated-only definer functions check the caller). 4/4 pass.
6. Wrote the reconciliation, security, release and production-change documents. No migration was applied and no production object was changed.

## Not done in this pass
Vercel deployment parity, Playwright E2E on this SHA, frontend/accessibility and SEO sweeps, env-var inventory, and monitoring evidence. These are tracked NOT_STARTED in the register.


## B-05 schema parity pass
Read-only comparison of public tables and views between production and a repo-built database. A NOT NULL-as-constraint artefact of the test engine was identified and excluded. Result: 32 of 36 shared relations identical; four differ only through the unapplied wayfinder and hybrid-snapshot migrations; no policy, grant or RLS differences. No production change and no code change.

## Enquiry-cap regression test
Added `supabase/tests/enquiry_rate_caps.test.ts` (12 tests) pinning the production-captured limits of `submit_property_enquiry`: anonymous 20 per property and 300 site-wide per 10 minutes, 5 per email per hour, signed-in callers exempt from the anonymous caps, window expiry, per-property isolation, and email-shape and unavailable-property rejection. No migration or production change.
