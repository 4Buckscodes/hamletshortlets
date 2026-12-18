# Phase 3B release runbook

Status: **prepared, not executed.** Nothing in this runbook has been applied to production. Every
production step needs the owner's explicit approval, a verified backup, and a staging rehearsal
(see `docs/DATABASE_RELEASE_CHECKLIST.md`).

## What changed since the independent review

| Review finding | Fix | Where |
| --- | --- | --- |
| B1 manual owner-settlement lines could be approved and paid, so a booking could be paid more than once | `record_ledger_adjustment` rejects `accommodation_revenue` and `mandatory_charges`. `update_payout_status` refuses a second approved or paid line of the same type for a booking | migration `20261218100000`, `src/lib/payoutGovernance.ts`, admin Ledger default type |
| B2 Paystack checkout reference binding existed only as an unapplied proposal, so edge functions would call missing objects | Additive migration creates the table and the `bind_`/`verify_` functions (service_role only). The enforcing trigger stays a later, separate proposal | migration `20261218110000`, proposal `paystack_checkout_reference_binding.sql` |
| B3 a payout note overwrote the ledger note, then paid was rejected | the ledger `note` is no longer overwritten. The payout note lives in the audit log | migration `20261218100000` |
| B4 a reversed payout could be moved to paid | `reversed` is terminal. Repeating `reversed` is idempotent | migration `20261218100000`, `payoutGovernance.ts` |
| P4 no rollback SQL | two rollback files | `supabase/rollbacks/20261218100000_*.rollback.sql`, `20261218110000_*.rollback.sql` |

The hashes in the earlier Phase 3B package are **superseded**: the migration text and the embedded copy in
`supabase/operations/proposals/payout_integrity_phase3a.sql` have changed. Recompute them before sign-off.

## Known production state (read-only, 2026-12-18)

- Project `jopnnevqnwrpldrojmdu`: 63 migration rows, latest `20261217182520`.
- 0 ledger rows, 5 bookings, no payouts. No real payment has been recorded.
- `update_payout_status` / `record_ledger_adjustment`: owner postgres, SECURITY DEFINER, `search_path=""`, ACL postgres, authenticated, service_role (no anon). Definitions match the pre-change text that the rollback restores.
- `paystack_checkout_references`, `bind_paystack_checkout_reference` and `verify_paystack_checkout_reference` do not exist.
- The RayProp outbox is recorded as `20261217182520`, but the repo carries it as `20261217150000`. **Migration history has drifted, so never run `supabase db push`.** Apply by reviewed SQL only.

## Approvals needed (record names and dates before starting)

1. Owner approval to change production schema.
2. A named operator and a named reviewer who did not write the change.
3. Confirmation that a backup or restore point exists and has been verified.
4. Staging rehearsal result (steps 1 to 5 below on a non-production database).

## Order of operations

### 0. Merge
Merge PR 265 plus this branch's fixes into `main` only after human review. This does not touch production data. Do not let a deploy of the app run ahead of the migrations.

### 1. Re-capture fingerprints (read-only, production)
```sql
select p.proname,
       md5(regexp_replace(lower(p.prosrc), '[[:space:]]+', '', 'g')) as fingerprint,
       p.prosecdef, p.proconfig, p.proacl
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('update_payout_status', 'record_ledger_adjustment');
```
The result must equal the preconditions in the proposal (`8b2241e1…`, `c55278f0…`). If it differs, stop and re-capture the rollback definitions first.

### 2. Paystack binding migration (before the edge functions)
Apply `supabase/migrations/20261218110000_paystack_checkout_reference_binding.sql`. Verify:
```sql
select to_regclass('public.paystack_checkout_references') is not null as table_ok,
       to_regprocedure('public.bind_paystack_checkout_reference(text,text)') is not null as bind_ok,
       to_regprocedure('public.verify_paystack_checkout_reference(text,text)') is not null as verify_ok;
select has_table_privilege('anon','public.paystack_checkout_references','select') as anon_select,
       has_table_privilege('authenticated','public.paystack_checkout_references','select') as auth_select;
```
Expect true, true, true, false, false.

### 3. Deploy edge functions
Deploy `paystack-initialize` and `paystack-webhook`, only after step 2. Order matters: the functions fail closed without the binding objects.

### 4. Payout hardening migration
Apply `supabase/migrations/20261218100000_payout_integrity_terminal_and_beneficiaries.sql` through the guarded proposal (which checks fingerprints first). Verify:
```sql
select p.proname, p.prosecdef, p.proconfig, p.proacl
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('update_payout_status','record_ledger_adjustment');
```
Expect SECURITY DEFINER, `search_path=""`, and no anon in the ACL.

### 5. Post-apply checks
- Run the Phase 3B regression tests against staging.
- Admin cannot record `accommodation_revenue` manually. A reversed payout cannot become paid.
- Ledger reconciles (Gate 4 in `DEFINITION_OF_DONE.md`).

### 6. Binding trigger (later, separate approval)
`supabase/operations/proposals/paystack_checkout_reference_binding.sql` adds the trigger that rejects unbound Paystack confirmations. Apply only once the deployed edge functions bind every checkout, which a real paid test booking proves.

### 7. Real paid test booking
A real paid booking by the team on a HAMLET-owned listing, then confirm the ledger rows and one payout approval end to end. Production has never recorded a payment, so this is the first live proof (Gate 2).

## Rollback

| Situation | Action |
| --- | --- |
| Payout migration misbehaves | run `supabase/rollbacks/20261218100000_*.rollback.sql` in a transaction. It refuses if an extension replaced the hooks. Reconcile any payouts written meanwhile by hand |
| Paystack migration or functions misbehave | redeploy the previous edge functions first, then run `supabase/rollbacks/20261218110000_*.rollback.sql`. It refuses if any reference is bound |

Never delete or reverse financial rows as part of a function rollback.

## Not covered here
- RayProp live API: the sandbox is hard-coded in code, so it needs its own change.
- Owner assignments, inventory floor, launch date, trademark and domain check.
- A named human reviewer sign-off, which only a human can give.

## Follow-up (drafted, NOT applied): public RPC abuse limits

`supabase/migrations/20261218120000_harden_public_enquiry_and_share_visit_limits.sql` (rollback in
`supabase/rollbacks/`) adds per-property enquiry caps, a real email check, per-link new-session
caps and namespaced idempotency keys for the anonymous enquiry and share-visit RPCs. It patches the
live definitions in place and fails loudly if an anchor is missing, so it is safe whether or not the
Dec-12 helper repointing is applied. Needs the same approvals as above before production. Tests:
`supabase/tests/public_rpc_hardening.test.ts`. `resolve_referral_code` still needs edge-level rate limiting.

## Follow-up (drafted, NOT applied): public_properties view owner

`20261212150000_harden_public_properties_view_owner.sql` would fail on production: it reads five
Wayfinder columns production does not have. `supabase/operations/proposals/public_properties_view_owner_production_safe.sql`
is a production-safe variant (optional columns become typed NULLs; the owner role gets column grants only
for columns that exist). Rollback: `supabase/rollbacks/public_properties_view_owner_production_safe.rollback.sql`.
Tests: `supabase/tests/public_properties_view_production_safe.test.ts` (with and without the Wayfinder columns).
Needs a rehearsal first: it creates a role and transfers view ownership, which PGlite cannot prove works
for the `postgres` role on Supabase. The `pg_net` ACL restriction is intentionally not included: the `net`
schema is owned by `supabase_admin`, so the postgres role cannot revoke from it.

## Parked: rehearse the public_properties view-owner proposal (revisit in ~10 days)

Status: **deferred by the owner on cost grounds** (a Supabase preview branch bills hourly compute, and
the budget is not available yet). No branch was created; the attempt to create one timed out waiting
for cost confirmation and was abandoned.

What is outstanding:
- The proposal `supabase/operations/proposals/public_properties_view_owner_production_safe.sql` is
  drafted and tested on PGlite only. Nobody has proved the `postgres` role on the real Supabase project
  can create the owner role and transfer the view's ownership.
- Until it is applied, the Supabase security advisor keeps reporting `public.public_properties` as a
  SECURITY DEFINER view (ERROR). The view itself was reviewed on 2026-12-18 and exposes only approved
  rows and an explicit column list, so this is a hardening item, not a known leak.

When revisited, either (a) create a Supabase branch named `rehearsal-view-owner`, run the proposal and
the rollback on it, check the advisor, then delete the branch the same day to limit cost; or
(b) apply the proposal directly to production inside its own transaction (it rolls back whole on any
failure), with the owner's approval and the rollback file ready.

Other open items carried from the same review: leaked-password protection toggle (Supabase dashboard,
Auth), `pg_net` ACL (needs `supabase_admin`, ask Supabase support), `resolve_referral_code` rate limiting
at the edge, and the unreviewed `rayprop_partner_workspace` migration that appeared on production on 2026-12-18.
