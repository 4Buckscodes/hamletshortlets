# Release Verification

Release candidate: branch `claude/engineering-completion-1797698196` (base 9a20714). Environment: Linux container, Node via `npm ci`.

| Gate | Result |
|------|--------|
| `npx tsc --noEmit` | exit 0 |
| `npx eslint` | exit 0 (pre-reinstall run; not repeated after test-only change) |
| `npx vitest run` | 111 files, 790/790 pass (baseline); `anon_function_surface` 4/4 after additions |
| `npm run build` | exit 0 |
| `npm audit --omit=dev` | 1 moderate (satori), accepted |
| Playwright E2E (Chromium, local build, scratchpad config pointing at the preinstalled browser) | 78 passed, exit 0 |
| Vercel preview/production parity | not checked |
| Production changes | none applied |

## Deployment parity (Vercel project `hamletshortlets-jonn`, read-only, 2026-12-19)
- Latest production deployment was BUILDING from `main` @ `1838ece6` (#307); previous READY production deployments were `9adcf132` (#305) and `e9eec7bb` (#303). Production tracks `main` commits, so it will not contain this branch until merged. Final state of the `1838ece6` build was not confirmed.
- `vercel.json` only sets the web-manifest headers. There are no Vercel cron entries, so the `CRON_SECRET` configured on Vercel has no consumer in the repo's `vercel.json` (see inventory).
- Main has moved since this branch's base: `30a0c81e` (#304) and `1838ece6` (#307). Merge or rebase before release (no conflicts expected: this branch only adds docs and one test file).

## Environment-variable inventory (names only; no values read)
| Name | Where | Status |
|------|-------|--------|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel prod+preview | Required, configured (unverified beyond presence) |
| `NEXT_PUBLIC_SITE_URL` | Vercel all targets | Required, configured |
| `GROQ_API_KEY`, `GROQ_MODEL` | Vercel all targets | Required for AI assistant, configured-but-unverified |
| `RESEND_API_KEY` | Vercel all targets | Configured; code consumers are Supabase edge functions, so the Vercel copy may be unneeded (verify, then remove) |
| `COMMUNICATIONS_DISPATCH_SECRET`, `CRON_SECRET` | Vercel prod | Documented in `docs/COMMUNICATIONS_INFRASTRUCTURE.md`; no consumer in `app/` or `src/`; the edge functions read `HAMLET_INTERNAL_DISPATCH_SECRET` instead. Name mismatch needs owner confirmation |
| `STAYINGAPI_KEY`, `STAYINGAPI_ENABLED`, `NEXT_PUBLIC_STAYINGAPI_PILOT_ENABLED` | Vercel | No reference in code: deprecated or unfinished |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | not set in Vercel | Optional, absent |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | not set | Legacy fallback in `src/legacy-pages`; dev-only |
| Edge functions: `PAYSTACK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `RESEND_*`, `HAMLET_INTERNAL_DISPATCH_SECRET`, `HAMLET_APP_URL`, `HAMLET_BOOKINGS_EMAIL`, `RAYPROP_API_KEY`, `RAYPROP_SANDBOX_API_KEY`, `RAYPROP_BOOKING_EMAIL`, `EXCHANGERATE_API_KEY` | Supabase function secrets | Secret names cannot be listed with the available tools: configured-but-unverified (BLOCKED_EXTERNAL) |

## Accessibility scan (axe-core, local production build)
7 public pages x 2 viewports: no serious or critical violations except one intermittent `color-contrast` (2 nodes) on `/` at 390px, first run only; 3 later runs clean (likely a transient animation state). Follow-up: capture the node on a repeat. Signed-in, partner and admin screens were not scanned.

## Monitoring evidence
Vercel runtime errors for `hamletshortlets-jonn`, last 7 days: none. Alerting (drains, log alerts, uptime monitor) could not be verified with the tools used; the owner must confirm it in the Vercel and Supabase dashboards.
