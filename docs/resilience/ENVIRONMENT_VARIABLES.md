# Environment variable inventory

Names only. This document never records a value. A value belongs in Vercel, Supabase Edge Function secrets, GitHub Actions, or the owner's password manager.

Scope: every variable read by `app/`, `src/`, `supabase/functions/`, `scripts/` (except `scripts/resilience/`), `e2e/`, `next.config.ts`, `playwright.config.ts` and `supabase/config.toml`. `NODE_ENV` is set by the runtime and is excluded.

`src/lib/environmentInventory.test.ts` fails when the code reads a variable that the first table does not list, when the table lists a variable the code does not read, or when a line in this file looks like a real key.

Where-set values: **Vercel**, **Supabase Edge Function secrets** (`npx supabase secrets set`), **automatic from Supabase**, **GitHub Actions**, **local/CI only**.

## Variables read by code

| Name | Where it is set | Secret? | Used by | What stops working if missing | Where to get a new value / how to rotate |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel (prod and preview) | no | `app/admin/integrations/rayprop/page.tsx`, `app/api/admin/properties/review/route.ts`, `app/api/booking-requests/route.ts`, `app/api/health/route.ts`, `app/api/partner/horatio/listing-draft/route.ts`, `app/api/partner/properties/route.ts`, `app/api/partner/share/card/route.ts`, `app/api/public/rayprop-listings/route.ts`, `app/stays/page.tsx`, `app/stays/[id]/page.tsx`, `src/components/site/PartnerAvailabilityCheck.tsx`, `src/lib/imageOptimiser.ts`, `src/lib/next-supabase.ts`, `src/lib/rayprop-public.ts`, `src/lib/supabase-public.ts`, `src/lib/supabase.ts` | No browser or server Supabase client is created (`src/lib/supabase.ts` sets `isSupabaseConfigured` to false). Example: the Horatio listing-draft route returns 401 and the partner share card returns 503. Setting only one half of the URL/key pair makes `src/lib/supabase.ts` throw when it loads. | Supabase dashboard, Project Settings, API. Public value. It is inlined at build time, so change it in Vercel and redeploy. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel (prod and preview) | no (publishable by design) | `app/admin/integrations/rayprop/page.tsx`, `app/api/admin/properties/review/route.ts`, `app/api/booking-requests/route.ts`, `app/api/health/route.ts`, `app/api/partner/horatio/listing-draft/route.ts`, `app/api/partner/properties/route.ts`, `app/api/partner/share/card/route.ts`, `app/api/public/rayprop-listings/route.ts`, `app/stays/page.tsx`, `app/stays/[id]/page.tsx`, `src/components/site/PartnerAvailabilityCheck.tsx`, `src/lib/imageOptimiser.ts`, `src/lib/next-supabase.ts`, `src/lib/rayprop-public.ts`, `src/lib/supabase-public.ts`, `src/lib/supabase.ts` | Same as above. | Supabase dashboard, Project Settings, API keys (publishable key). It is inlined at build time, so redeploy after a change. |
| `VITE_SUPABASE_URL` | local/CI only (legacy fallback; not set on Vercel per `docs/RELEASE_VERIFICATION.md`) | no | `app/api/admin/properties/review/route.ts`, `app/api/booking-requests/route.ts`, `app/api/health/route.ts`, `app/api/partner/properties/route.ts`, `src/lib/next-supabase.ts`, `src/lib/supabase-public.ts`, `src/lib/supabase.ts` | Nothing while the `NEXT_PUBLIC_` pair is set. It is read only when `NEXT_PUBLIC_SUPABASE_URL` is empty. | Same value as `NEXT_PUBLIC_SUPABASE_URL`. Candidate for removal once the `/legacy` bridge is retired. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | local/CI only (legacy fallback) | no | `app/api/admin/properties/review/route.ts`, `app/api/booking-requests/route.ts`, `app/api/health/route.ts`, `app/api/partner/properties/route.ts`, `src/lib/next-supabase.ts`, `src/lib/supabase-public.ts`, `src/lib/supabase.ts` | Nothing while the `NEXT_PUBLIC_` pair is set. | Same value as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. |
| `NEXT_PUBLIC_SITE_URL` | Vercel (all targets) | no | `src/lib/share-artwork.tsx` | Nothing fails. Share artwork uses `https://hamlet.rest` as its origin, so links from a non-production deployment point at production. | The canonical public origin, `https://hamlet.rest`. Set by the owner. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Vercel (optional; not set per `docs/RELEASE_VERIFICATION.md`) | no | `next.config.ts`, `src/lib/analyticsConsent.ts` | Analytics stays off. Google hosts are left out of the Content Security Policy. | Google Analytics, Admin, Data streams. Public identifier. Redeploy after a change. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Vercel (optional; not set) | no | `app/layout.tsx` | No Google verification meta tag is rendered, so Search Console ownership cannot be verified through the tag. | Google Search Console, property settings, HTML tag method. Public token. |
| `GROQ_API_KEY` | Vercel (all targets) | yes | `app/api/partner/horatio/listing-draft/route.ts`, `app/api/public/voice-search/transcribe/route.ts` | Voice search returns 503 ("Voice is not available right now"). Horatio listing-draft returns 503 ("not configured yet"). | Groq console, API keys. Create a new key, set it in Vercel for all targets, redeploy, then revoke the old key. |
| `GROQ_MODEL` | Vercel (optional; code has a default) | no | `app/api/partner/horatio/listing-draft/route.ts` | Nothing fails. Falls back to `qwen/qwen3.8-27b`. | Groq model catalogue. |
| `GROQ_WHISPER_MODEL` | Vercel (optional; not recorded in any doc, confirm) | no | `app/api/public/voice-search/transcribe/route.ts` | Nothing fails. Falls back to `whisper-large-v3-turbo`. | Groq model catalogue. |
| `SUPABASE_URL` | automatic from Supabase | no | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/admin-send-email/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/external-booking-request/index.ts`, `supabase/functions/fx-rates-refresh/index.ts`, `supabase/functions/paystack-initialize/index.ts`, `supabase/functions/paystack-webhook/index.ts`, `supabase/functions/rayprop-booking-notifications/index.ts`, `supabase/functions/rayprop-listings/index.ts`, `supabase/functions/rayprop-public-listings/index.ts`, `supabase/functions/rayprop-sync/index.ts` | Functions that need the database return 503 or "not configured". | Not user-managed. Supabase injects it. Do not copy it into Vercel or any `NEXT_PUBLIC_` or `VITE_` variable. |
| `SUPABASE_SERVICE_ROLE_KEY` | automatic from Supabase | yes | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/admin-send-email/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/external-booking-request/index.ts`, `supabase/functions/fx-rates-refresh/index.ts`, `supabase/functions/paystack-initialize/index.ts`, `supabase/functions/paystack-webhook/index.ts`, `supabase/functions/rayprop-booking-notifications/index.ts`, `supabase/functions/rayprop-listings/index.ts`, `supabase/functions/rayprop-public-listings/index.ts`, `supabase/functions/rayprop-sync/index.ts` | Same as above. Example: `paystack-initialize` returns 503 "Supabase service credentials are not configured." | Supabase dashboard, Project Settings, API. Rotating it is a production security action that needs owner approval. Verify function calls afterwards. |
| `HAMLET_INTERNAL_DISPATCH_SECRET` | Supabase Edge Function secrets (optional, see the Vault section below) | yes | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/fx-rates-refresh/index.ts`, `supabase/functions/rayprop-booking-notifications/index.ts`, `supabase/functions/rayprop-sync/index.ts` | The environment-variable match is skipped. Cron callers still pass through the Vault check, so scheduled jobs keep working. If the Vault check also fails, the function returns 401. | Generate a random value of at least 32 characters. Rotate it together with the Vault copy. See the Vault section. |
| `RESEND_API_KEY` | Supabase Edge Function secrets (the Vercel copy listed in `docs/RELEASE_VERIFICATION.md` is not read by any code) | yes | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/admin-send-email/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/rayprop-booking-notifications/index.ts` | Booking notifications are marked failed with a retry backoff ("RESEND_API_KEY secret is not configured."). Customer and admin dispatch return 503 and send nothing. `admin-send-email` returns 503. | Resend dashboard, API keys (sending access). Create a new key, run `npx supabase secrets set RESEND_API_KEY=<value>`, send a test, then revoke the old key. |
| `RESEND_FROM_EMAIL` | Supabase Edge Function secrets | no | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/admin-send-email/index.ts` (fallback), `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/rayprop-booking-notifications/index.ts` | Booking, customer and admin mail fail their configuration check. RayProp dispatch returns 503 and claims no queue rows. `admin-send-email` returns 503 unless `RESEND_OUTREACH_FROM_EMAIL` is set. | Resend dashboard, verified sending domain. Format: `Name <address>`. |
| `RESEND_REPLY_TO_EMAIL` | Supabase Edge Function secrets (optional) | no | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/admin-send-email/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts` | Mail is sent without a Reply-To header. Nothing fails. | The reply mailbox chosen by the owner (see `docs/COMMUNICATIONS_INFRASTRUCTURE.md`). |
| `RESEND_OUTREACH_FROM_EMAIL` | Supabase Edge Function secrets (optional) | no | `supabase/functions/admin-send-email/index.ts` | Outreach mail uses `RESEND_FROM_EMAIL` instead. | Same as `RESEND_FROM_EMAIL`, for a separate outreach sender identity. |
| `HAMLET_BOOKINGS_EMAIL` | Supabase Edge Function secrets | no | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/booking-notifications/index.ts` | Operations booking mail fails its configuration check ("HAMLET_BOOKINGS_EMAIL secret is not configured..."). `admin-notifications-dispatch` returns 503 and sends nothing. | Operations inbox chosen by the owner. |
| `HAMLET_APP_URL` | Supabase Edge Function secrets | no | `supabase/functions/admin-notifications-dispatch/index.ts`, `supabase/functions/booking-notifications/index.ts`, `supabase/functions/customer-notifications-dispatch/index.ts`, `supabase/functions/paystack-initialize/index.ts` | `booking-notifications` fails every booking email (it requires a valid HTTPS or localhost origin). The other three fall back to `https://hamlet.rest`, so a non-production project would link to production. | The canonical public origin, `https://hamlet.rest`. |
| `PAYSTACK_SECRET_KEY` | Supabase Edge Function secrets | yes | `supabase/functions/paystack-initialize/index.ts`, `supabase/functions/paystack-webhook/index.ts` | `paystack-initialize` returns 503 (provider not configured), so no card is charged. `paystack-webhook` returns 503 and confirms no payment. Webhook signatures are HMAC-SHA512 over the body with this key, so a wrong key rejects every webhook. | Paystack dashboard, Settings, API keys and webhooks. Rotation needs Paystack-side confirmation. See `docs/PAYSTACK_CONNECTION_CHECKLIST.md`. |
| `RAYPROP_API_KEY` | Supabase Edge Function secrets | yes | `supabase/functions/rayprop-availability/index.ts`, `supabase/functions/rayprop-listings/index.ts`, `supabase/functions/rayprop-public-listings/index.ts`, `supabase/functions/rayprop-sync/index.ts` | Falls back to `RAYPROP_SANDBOX_API_KEY`. Its presence also sets the `environment` label to `live` (otherwise `sandbox`) in listing responses. With both keys missing: availability returns 503, sync returns 503 (`rate_provider_not_configured`), and the admin listings route returns 503. Public listings still serve the stored copy while the database is reachable. | Issued by RayProp to HAMLET's partner account. Keep it server-side only. See `docs/RAYPROP_LIVE_BOOKING_INTEGRATION_READINESS.md`. |
| `RAYPROP_SANDBOX_API_KEY` | Supabase Edge Function secrets | yes | `supabase/functions/rayprop-availability/index.ts`, `supabase/functions/rayprop-listings/index.ts`, `supabase/functions/rayprop-public-listings/index.ts`, `supabase/functions/rayprop-sync/index.ts` | Used only when `RAYPROP_API_KEY` is unset. Without either key the RayProp functions return 503. | RayProp sandbox account. Never use a live key for tests. |
| `RAYPROP_BOOKING_EMAIL` | Supabase Edge Function secrets | no | `supabase/functions/rayprop-booking-notifications/index.ts` | Returns 503 ("not configured. No queue items were claimed"). RayProp booking mail stays queued. | RayProp operations mailbox chosen by the owner. |
| `EXCHANGERATE_API_KEY` | Supabase Edge Function secrets | yes | `supabase/functions/fx-rates-refresh/index.ts` | The refresh returns 503 (`rate_provider_not_configured`) and writes no new rate. | ExchangeRate-API account dashboard. Create a new key, run `npx supabase secrets set EXCHANGERATE_API_KEY=<value>`, check the next scheduled run, then revoke the old key. |
| `CI` | GitHub Actions (set automatically) | no | `playwright.config.ts` | Local runs only: retries 0, an already-running server on `127.0.0.1:3000` is reused, and the list reporter is used. Nothing breaks. | Not applicable. GitHub Actions sets it. Do not set it by hand. |
| `TARGET_URL` | local/CI only (optional) | no | `scripts/verify-cutover-readiness.mjs` | The script checks its hard-coded default deployment. Set it to test another deployment. The script is read-only (GET and unauthenticated probes). | Not applicable. Public URL. |
| `GOOGLE_OAUTH_CLIENT_ID` | local/CI only (read by `supabase start`; production Google sign-in is set in the Supabase dashboard) | no | `supabase/config.toml` | Nothing while `[auth.external.google]` is `enabled = false`, which is the committed state. Whether `supabase start` fails when the value is unset is not verified in this repo. | Google Cloud console, OAuth client (see `docs/GOOGLE_OAUTH_SETUP.md`). |
| `GOOGLE_OAUTH_CLIENT_SECRET` | local/CI only (same as above) | yes | `supabase/config.toml` | Same as above. | Google Cloud console. Add a new client secret, update Supabase dashboard, Auth, Providers, Google and your local shell, then delete the old secret in Google. |

## Register M-02: documented but not read by code

These names appear in `docs/ENGINEERING_COMPLETION_REGISTER.md` row M-02 and `docs/RELEASE_VERIFICATION.md`. The register writes `STAYINGAPI_*`. The three names below are the ones `docs/RELEASE_VERIFICATION.md` records. No code in the scanned paths or anywhere else in the repository reads them. Values were not read. Vercel-side presence comes from the read-only check dated 2026-12-19.

| Name | Where it was seen | Code consumer | Action |
|---|---|---|---|
| `CRON_SECRET` | Vercel (prod) | None. `vercel.json` has no cron entries. | Confirm with the owner, then delete from Vercel or document a consumer. |
| `COMMUNICATIONS_DISPATCH_SECRET` | Vercel (prod) | None. The functions read `HAMLET_INTERNAL_DISPATCH_SECRET`. | Confirm the name mismatch with the owner, then delete or rename. |
| `STAYINGAPI_KEY` | Vercel | None | Delete if the integration is abandoned. |
| `STAYINGAPI_ENABLED` | Vercel | None | Delete if the integration is abandoned. |
| `NEXT_PUBLIC_STAYINGAPI_PILOT_ENABLED` | Vercel | None | Delete if the integration is abandoned. |

## Internal dispatch secret: Vault copy and `HAMLET_INTERNAL_DISPATCH_SECRET`

Two copies of the same internal token exist. Neither value is recorded here.

1. **Vault copy.** Supabase Vault holds a secret named `hamlet_email_dispatch_secret`. `supabase/migrations/20261109071000_vault_backed_email_dispatch.sql` created it and the verifier `public.verify_hamlet_email_dispatch_secret(candidate_secret text)`, which is callable only by `service_role` and requires at least 32 characters. `supabase/migrations/20261118062000_ensure_email_dispatch_vault_secret.sql` creates the secret only when no row with that name exists, so re-running it does not rotate the value.
2. **Environment copy.** The Edge Function secret `HAMLET_INTERNAL_DISPATCH_SECRET`.

**Who sends the Vault value.** The pg_cron jobs in `supabase/operations/schedule-email-dispatch-cron.sql`, `supabase/operations/schedule-rayprop-booking-email-dispatch.sql`, and the migrations `supabase/migrations/20261127121000_fx_rate_auto_refresh.sql` and `supabase/migrations/20261205120000_provider_listing_cache.sql` read the Vault value at run time and send it in the header `x-hamlet-internal-secret`.

**How the functions check it.** Each of `admin-notifications-dispatch`, `booking-notifications`, `customer-notifications-dispatch`, `fx-rates-refresh`, `rayprop-booking-notifications` and `rayprop-sync` accepts the request when the header is at least 32 characters and either:

- it equals `HAMLET_INTERNAL_DISPATCH_SECRET` (which must itself be at least 32 characters in every function except `booking-notifications`, where 16 is enough), or
- `verify_hamlet_email_dispatch_secret` returns true for it, which compares it with the Vault value.

**What must match on rotation.** The cron sends the Vault value, and the RPC check accepts it on its own. So the cron keeps working without the environment copy. The two checks are alternatives, though, so an old value is accepted by whichever copy still holds it. To retire the old token, change both copies to the same new value in one window, or remove `HAMLET_INTERNAL_DISPATCH_SECRET` entirely if no external caller depends on it. Leaving the old environment value in place keeps it valid.

**Rotation procedure (documentation only; do not run without owner approval):**

1. Generate a random value of at least 32 characters offline. Do not paste it into chat or Git. Record the current value in the owner's secret store first so you can roll back.
2. In the production Supabase SQL editor, update the Vault secret, for example `select vault.update_secret(id, '<NEW_VALUE>') from vault.secrets where name = 'hamlet_email_dispatch_secret';`. Confirm the function signature in your Supabase version first. The next cron run uses the new value, and the RPC check accepts it immediately, so no redeploy is needed.
3. Set the same value in the environment copy: `npx supabase secrets set HAMLET_INTERNAL_DISPATCH_SECRET=<NEW_VALUE>`, or unset it.
4. Check the next minute's cron runs in the function logs: they should be authorised, not 401.
5. Rollback: put the recorded value back in both copies.

## Known discrepancies (not changed by this document)

- `.env.example` lists `GROQ_API_KEY` and `GROQ_MODEL` under "SERVER-ONLY SECRETS (Supabase Edge Function secrets)". Both are read by Next.js route handlers, so they belong in Vercel.
- `docs/RELEASE_VERIFICATION.md` lists `GROQ_MODEL` as required. The code has a default.
- `docs/RELEASE_VERIFICATION.md` lists `RESEND_API_KEY` on Vercel. No code under `app/` or `src/` reads it, so the Vercel copy appears unused.
- `docs/RAYPROP_LIVE_BOOKING_INTEGRATION_READINESS.md` says `external-booking-request` prefers `RAYPROP_API_KEY`. `supabase/functions/external-booking-request/index.ts` reads no RayProp variable.
- Booking notifications with missing configuration are marked `failed` with a retry backoff in `supabase/functions/booking-notifications/handler.ts`. `docs/DEPLOYMENT_AND_ROLLBACK.md` describes them as "queued".
- `supabase/operations/*.sql` and the migrations hard-code the production project URL and a publishable key. The key is not secret, but these files must change if the project changes.

## Test coverage

`src/lib/environmentInventory.test.ts` runs in `npm test`. It uses the patterns `process.env.X`, `process.env?.X`, `process.env['X']`, `import.meta.env.X`, `Deno.env.get('X')`, `runtime.env.get('X')`, the `runtimeEnv`/`viteEnv` aliases in `src/lib/supabase.ts`, and `env(X)` in `supabase/config.toml`. It skips `*.test.*` files, `node_modules`, `scripts/resilience/` and `NODE_ENV`.

When you add a variable, add a row to the first table in the same change. When you add a code read of a name listed in the M-02 table, move that row into the first table.

## Used only by the resilience tools

These are never read by the website. Set them in GitHub (Settings, Environments, `production-backup`, or repository
variables), or on the machine of the person running the tool.

| Name | Secret? | Used by |
|---|---|---|
| `BACKUP_ENABLED`, `UPTIME_ENABLED` | no | On/off switches (repository variables) for the backup and uptime workflows |
| `UPTIME_TARGET_URL` | no | `scripts/resilience/uptime-check.mjs`; defaults to the live site |
| `BACKUP_DATABASE_URL` | **yes** | `scripts/resilience/backup-database.sh` |
| `BACKUP_AGE_RECIPIENT` | no (public key) | Both backup scripts |
| `BACKUP_AGE_IDENTITY_FILE` | **yes** (path to the private key; never in GitHub) | `scripts/resilience/verify-backup.sh` |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION` | no, but keep private | `.github/workflows/backup.yml` |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | **yes** | `.github/workflows/backup.yml` |
| `BACKUP_OUTPUT_DIR`, `RESTORE_DATABASE_URL`, `RESTORE_ALLOW_REMOTE_HOST`, `DRILL_ADMIN_DATABASE_URL`, `PG_BIN` | database URLs are | Backup, verify and drill scripts |

The backup job also needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and payment reconciliation needs
`PAYSTACK_SECRET_KEY`, all described above.
