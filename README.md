# HAMLET.REST — Verified Lagos Shortlets Marketplace

**Tagline:** *Your stay, sorted.*  
**Parent Brand:** Abundance Abodes (Lagos, Nigeria)  
**Primary Architecture:** Next.js App Router + TypeScript + Tailwind CSS + Supabase.

## Overview
HAMLET.REST is a verification-led shortlet marketplace for Lagos. It supports public discovery, guest booking requests, partner property workflows, and admin operations for listing review, booking oversight, issue resolution and ledger reconciliation.

## Commercial model
HAMLET's confirmed guest service fee is **20% of the owner's agreed accommodation rate (`B`)**, added on top of `B` and included in the displayed guest-facing stay price (`B × 1.20` — never added a second time at checkout). Commercial allocations, the 2.5% partner referral reward, payment-reserve reconciliation, display-only foreign-currency equivalents (no exchange-rate markup; payment is always NGN via Paystack), and configurable (currently inactive) owner service policies are specified in [MVP_SPECIFICATION.md](MVP_SPECIFICATION.md), [docs/PRICING_AND_PAYMENT_CONTRACT.md](docs/PRICING_AND_PAYMENT_CONTRACT.md), and [docs/OWNER_COMMERCIAL_AND_STORAGE_ARCHITECTURE.md](docs/OWNER_COMMERCIAL_AND_STORAGE_ARCHITECTURE.md). Provider-fee pass-through and future owner service schedules remain subject to founder and legal sign-off.

HAMLET adds no exchange-rate markup: foreign-currency amounts are display-only and payment is always charged in NGN through Paystack. See [docs/adr/0001-retire-fx-buffer.md](docs/adr/0001-retire-fx-buffer.md) for the decision, [docs/AI_AND_LLM_INSTRUCTIONS.md](docs/AI_AND_LLM_INSTRUCTIONS.md) for the rules AI surfaces must follow, and [docs/FX_BUFFER_DECOMMISSION_AUDIT.md](docs/FX_BUFFER_DECOMMISSION_AUDIT.md) for the audit.

## Local development
1. Copy `.env.example` to `.env.local` and configure the required Supabase credentials.
2. Run `npm ci`.
3. Run `npm run dev`.

## Quality commands
```bash
npm run lint
npm test
npm run build
npm run test:e2e
```

## Product and release documentation
- [MVP Specification](MVP_SPECIFICATION.md) — scope, approved commercial model and acceptance criteria.
- [Commercial Model Reconciliation](docs/COMMERCIAL_MODEL_RECONCILIATION.md) — decision record and alignment checklist.
- [Pricing & Payment Contract](docs/PRICING_AND_PAYMENT_CONTRACT.md) — authoritative calculation, allocation, FX and payment integrity rules.
- [Owner Commercial & Storage Architecture](docs/OWNER_COMMERCIAL_AND_STORAGE_ARCHITECTURE.md) — configurable owner service fees, verification charges, upload limits, storage quotas and billing gap plan.
- [Release Readiness](docs/RELEASE_READINESS.md) — evidence-based production gates.
- [Route Parity](docs/ROUTE_PARITY.md) — legacy to Next.js parity.
- [Database Release Checklist](docs/DATABASE_RELEASE_CHECKLIST.md) — migration review and verification.
- [Partner Desk prototype](public/partner-desk/README.md) — standalone interactive redesign of the partner workspace for Abdul-Rasheed's desk, served at `/partner-desk/index.html` (prototype only; sample analytics, no backend).
- [Deployment & Rollback](docs/DEPLOYMENT_AND_ROLLBACK.md) — deployment and rollback procedure.

A successful build alone does not establish production readiness. Real approved inventory, production provider configuration, payment tests, legal/operations sign-off and reconciled financial records remain necessary.
