# HAMLET: rules for anyone (human or AI) changing this repository

HAMLET is a live Lagos shortlet marketplace: Next.js on Vercel, Supabase (Postgres, Auth, Storage, Edge
Functions), Paystack payments, Resend email, RayProp partner inventory. The owner is not an engineer: explain
in plain language, and say what was actually verified.

The owner's [Master Engineering Directive](docs/resilience/DIRECTIVE.md) governs all work. The short version:
**assume every provider, account and person will fail one day; HAMLET must keep operating and be recoverable.**

## Never do these without the owner's explicit approval in the conversation
- Write to the production database (including migrations, `db push`, migration repair) or delete production data.
- Deploy Edge Functions, or change production auth, security, DNS, domain or environment settings.
- Rotate credentials, grant anyone privileged access, or transfer ownership of any account.
- Change payment settlement, payouts, refunds, pricing or commission rules.
- Disable or weaken a security control, a test or a CI check.
- Merge to `main`: Vercel deploys it straight to production.

Read-only production queries are fine when needed. Fetch counts and settings, not personal data.

## This repository is public
Never commit secrets, customer data, backups, or a description of a live weakness someone could exploit.
Report those to the owner directly. `npm run scan:secrets` must pass.

## Before changing code
1. Read the code involved and look for an existing implementation first. Much is already built and documented.
2. Work on a branch. Make the smallest safe change.
3. Payments, bookings, access rules and migrations: write down what happens if this fails, is abused, or its
   provider disappears, and how to undo it.

## Rules the code relies on
- Payment is confirmed only by Paystack's signed webhook, never by the browser. Confirmation is idempotent.
- Guests see one total in NGN; see `docs/PRICING_AND_PAYMENT_CONTRACT.md`. Do not re-derive prices elsewhere.
- Authorisation lives in Postgres (RLS and RPC checks), not in the UI. New `SECURITY DEFINER` functions must pin
  `search_path`, check the caller, and revoke the default execute grant.
- RayProp only supplements HAMLET's own listings. Its failure must never hide or slow them down.
- Applied migrations are never edited. Add a new one, plus a rollback in `supabase/rollbacks/` for risky changes.
- A new environment variable goes in `docs/resilience/ENVIRONMENT_VARIABLES.md` and `.env.example` (a test checks).
- A new outside service goes in `docs/resilience/DEPENDENCY_REGISTER.md` before it is used.

## Checks before saying something is done
```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
npm run test:e2e
npm run scan:secrets
npm run drill:restore   # when migrations or backup scripts change
```

Report each piece of work as one of: **implemented, tested, deployed, production-verified**. Never use a later
word than the evidence supports. Include remaining risks and rollback steps, and update
`docs/resilience/RESILIENCE_REGISTER.md` when a risk changes. Code being written does not resolve a risk.

## Where things are
- `docs/resilience/`: directive, registers, backup and restore, monitoring, access, payment reconciliation
- `docs/DEPLOYMENT_AND_ROLLBACK.md`, `docs/OPERATIONS_RUNBOOK.md`, `docs/DATABASE_RELEASE_CHECKLIST.md`
- `docs/DEFINITION_OF_DONE.md`: the launch gates
- `DESIGN.md`, `PRODUCT.md`: design and product rules
