# HAMLET.REST — Supabase Database Compatibility & Release Checklist

**Live Project Ref:** `jopnnevqnwrpldrojmdu`  
**Important Governance Rule:** Never apply production schema migrations without explicit owner approval, a verified backup/snapshot, and staging rehearsal.

---

## 1. Audited Live Schema Compatibility Summary (2026-10-26)

**Key Finding:** The merged Next.js App Router codebase (`main` @ `b2877c47`+) is **100% compatible with the unmodified live production database today** — **zero SQL migrations are required prior to custom-domain cutover**:

- **All `17` core tables exist with `RLS = true`:** `admin_audit_log`, `admin_bootstrap_emails`, `booking_caution_deposits`, `booking_feedback`, `booking_issues`, `booking_notifications`, `booking_payment_records`, `bookings`, `currency_exchange_rates`, `partner_applications`, `partner_referral_rewards`, `partner_referrals`, `profiles`, `properties`, `property_access`, `property_availability_blocks`, `property_private_records`.
- **Storage bucket `property-media` is live (`public: true`).**
- **All `58` core RPCs & triggers called by Next.js are live:**
  - `submit_partner_property` & `update_and_resubmit_partner_property` already support `'draft'` status listings on live `jopnnevqnwrpldrojmdu`.
  - `get_unavailable_property_ids` & `enforce_booking_request_integrity` already enforce `pg_advisory_xact_lock`, `first_available_date`, `property_availability_blocks`, `confirmed` bookings, non-expired `awaiting_payment` 2-hour holds, and authoritative pricing (`v2_20pct_markup_10pct_fx_buffer` at the time of that inspection; `v3_20pct_guest_fee_no_fx_markup` after `20261219140000_retire_fx_buffer.sql`).
  - `confirm_booking_payment_webhook`, `transition_booking`, `transition_booking_issue`, `record_booking_refund`, `update_payout_status`, `transition_caution_deposit`, `review_partner_property`, `review_partner_application`, `set_partner_account_status`, and `set_guest_account_status` are all live.
- **Unapplied Wayfinder columns are safely gated:** `PUBLIC_PROPERTY_SELECT` queries only guaranteed live columns, and `isMissingSchemaObjectError` gracefully gates `probePropertyWayfinderMeta` and `get_guest_booking_wayfinder` until `20261024180000` is applied.

---

## 2. Migration History Mapping & Critical CLI Repair Note

### Why Raw `npx supabase db push` Must Not Be Run Without `migration repair`
On live `jopnnevqnwrpldrojmdu`, the first 14 repository migrations (`20261022120000_initial_schema.sql` through `20261024140000_endpoint_bugfixes_and_ux_parity.sql`) are **already applied**, but `supabase_migrations.schema_migrations` records the 8 tracked migrations under server-assigned UTC timestamps:

| Local Repository Migration File | Live Status on `jopnnevqnwrpldrojmdu` | Recorded Remote Version in `schema_migrations` |
| --- | --- | --- |
| `20261022120000_initial_schema.sql` .. `20261022143000_booking_lifecycle.sql` (6 files) | **Applied** (initial SQL bootstrap) | *(predates `schema_migrations` rows)* |
| `20261023100000_payments_ledger_and_operations.sql` | **Applied** | `20261023134953` |
| `20261023120000_pilot_feedback_partner_governance_and_corrections.sql` | **Applied** | `20261023135103` |
| `20261023150000_guest_signup_profile_phone.sql` | **Applied** | `20261023135113` |
| `20261023180000_booking_notifications_and_resend_outbox.sql` | **Applied** | `20261023135157` |
| `20261023200000_endpoint_hardening_and_parity.sql` | **Applied** | `20261023135222` |
| `20261023220000_mvp_live_readiness.sql` | **Applied** | `20261023145604` |
| `20261024100000_availability_referrals_pricing_fx_settlement.sql` | **Applied** | `20261024065745` |
| `20261024140000_endpoint_bugfixes_and_ux_parity.sql` | **Applied** | `20261024073312` |
| `20261024180000_hamlet_wayfinder_arrival_guidance.sql` | **Pending (Optional Feature)** | — |
| `20261026100000_booking_overlap_rpc.sql`, `20261026120000_nextjs_mvp_rpc_and_overlap_hardening.sql` | **Deleted 2026-12-01** (the `has_booking_overlap` helper was never deployed or used) | — |

---

### Status update (2026-11-28): migration history repaired

The mapping table above describes the state on 2026-10-26 and is kept for history. On 2026-11-28 the history table on `jopnnevqnwrpldrojmdu` was repaired to match the repository:

- `supabase_migrations.schema_migrations` now holds one row per file in `supabase/migrations/`, under the **repository's version number**, except the one file that is intentionally still pending: `20261024180000` (Wayfinder). The two booking-overlap files that were also pending at the time (`20261026100000`, `20261026120000`) were deleted on 2026-12-01: nothing called `has_booking_overlap` and the live trigger plus `get_unavailable_property_ids` already prevent double bookings.
- 32 rows that production had recorded under its own timestamps were re-labelled in place (statements kept), 2 production-only hotfix rows (`20261118160927`, `20261118161928`) were removed, and 13 rows were added for migrations whose objects or end state already exist (the six `20261022*` bootstrap files and the seven superseded `20261028`–`20261031` referral files).
- A full copy of the table from before the repair is kept in `supabase_migrations.history_repair_backup_20261128`.
- Nothing in the schema, data or functions changed.

**Rules that keep it aligned**

1. **Rename the file to the applied version.** Applying through the Supabase MCP or dashboard stamps the apply-time timestamp. Straight after applying, rename the repository file to that version (keep the name) and merge it, so the repository and `schema_migrations` agree.
2. **Do not run `supabase db push` while pending files exist.** Until the Wayfinder decision is made, a push would deploy that file. Run `npx supabase db push --dry-run` first and confirm it lists only what you intend.
3. **Do not run `supabase migration repair` for the old timestamps** (`20261023134953` etc.). Those versions no longer exist in the history table.
4. **Check drift after any manual apply:** every file in `supabase/migrations/` except the pending ones should have a row with the same version in `supabase_migrations.schema_migrations`, and there should be no extra rows.

---

## 3. Safe Procedure When Applying the Optional Pending Migrations

When the owner approves enabling **Wayfinder Arrival Guides** (`20261024180000`):

1. **Take a manual Supabase Database Backup** in Supabase Dashboard (`Database → Backups`).
2. **Verify local PGlite test suite passes**:
   ```bash
   npm test
   ```
3. **History alignment is already done** (see the 2026-11-28 status update above). Do **not** repeat the old `migration repair` commands. Instead confirm there is no drift: every repository file except the pending ones has a `schema_migrations` row with the same version.
4. **Dry-run first (`--dry-run`)** and confirm **only** `20261024180000` is queued:
   ```bash
   npx supabase db push --dry-run
   npx supabase db push
   ```

---

## 4. Post-Migration Read-Only Verification Queries

```sql
-- 1. Confirm RLS remains enabled on every public table
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- 2. Confirm the public availability RPC exists
select proname, prosecdef
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname = 'get_unavailable_property_ids';

-- 3. Confirm active FX reference rates
select currency, ngn_per_unit, source, is_active, expires_at
from public.currency_exchange_rates;

-- 4. After 20261219140000_retire_fx_buffer.sql: no legacy uplift remains on any unpaid booking
select count(*) as legacy_unpaid
from public.bookings
where status in ('requested','checking','awaiting_payment')
  and (international_buffer_ngn_equiv > 0 or settlement_total_ngn <> guest_total); -- expect 0
```

---

## 5. Database Rollback Compatibility

- `20261024180000` (Wayfinder tables + nullable `properties` columns) is **strictly additive** — it does not alter existing column types, drop constraints, or change `bookings` / `properties` RLS policies.
- Rolling back the frontend between Next.js (`hamletshortlets-jonn`) and Vite (`hamletshortlets`) requires **zero database rollback**.
