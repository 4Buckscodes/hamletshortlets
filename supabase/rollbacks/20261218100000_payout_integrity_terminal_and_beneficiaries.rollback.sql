-- ROLLBACK for 20261218100000_payout_integrity_terminal_and_beneficiaries.sql (Phase 3B core).
--
-- NOT a migration: keep this file out of supabase/migrations. Run it only as a deliberate,
-- approved rollback, in a transaction, by a named operator.
--
-- Restores the two payout RPCs to the exact definitions read from production
-- (project jopnnevqnwrpldrojmdu, pg_get_functiondef) on 2026-12-18, i.e. the pre-change state,
-- including their grants (owner postgres; EXECUTE for authenticated and service_role; none for
-- anon/PUBLIC) and the absence of function comments.
--
-- Re-capture and diff these definitions again immediately before the change window. If production
-- changed since 2026-12-18, update this file from the fresh capture before relying on it.
--
-- Data: this does not touch ledger rows. Any payout writes made while the hardened version was live
-- (statuses, audit entries) must be reconciled separately; never reverse financial rows as part of
-- a function rollback. The two private extension hooks are removed only when they are still the
-- default-deny stubs; if an extension has replaced them the script stops, because removing them
-- could strand extension payouts.

begin;

do $guard$
begin
  if to_regprocedure('public.is_payout_extension_type(text)') is not null
     and (select pg_get_functiondef(to_regprocedure('public.is_payout_extension_type(text)'))) !~ 'select\s+false' then
    raise exception 'Rollback refused: the payout extension hook has been replaced by an installed extension. Reconcile extension payouts first.';
  end if;
end;
$guard$;

CREATE OR REPLACE FUNCTION public.record_ledger_adjustment(target_booking_id text, entry_type text, entry_amount integer, entry_status text, entry_description text, provider_ref text DEFAULT NULL::text, entry_variance integer DEFAULT 0, entry_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_id uuid := (select auth.uid());
  admin_name text;
  booking_row public.bookings%rowtype;
  created_id uuid;
  clean_desc text := btrim(coalesce(entry_description, ''));
  clean_note text := nullif(btrim(coalesce(entry_note, '')), '');
  clean_ref text := nullif(btrim(coalesce(provider_ref, '')), '');
begin
  if actor_id is null or not public.has_role('admin') then
    raise exception 'Only administrators can record manual ledger entries.';
  end if;

  if entry_type not in (
    'guest_charge', 'guest_service_fee', 'accommodation_revenue',
    'mandatory_charges', 'provider_charge', 'partner_commission',
    'closing_agent_commission', 'referral_reward', 'hamlet_allocation',
    'payment_reserve', 'international_buffer', 'deposit_hold',
    'caution_refund', 'caution_deduction', 'commission_reversal',
    'referral_reversal', 'refund'
  ) then
    raise exception 'Unsupported ledger entry type %.', entry_type;
  end if;

  if entry_status not in ('recorded', 'reconciled', 'settled', 'pending', 'flagged') then
    raise exception 'Unsupported ledger status %.', entry_status;
  end if;

  if entry_amount is null or entry_amount < 0 then
    raise exception 'Ledger entry amount must be a non-negative integer.';
  end if;

  if length(clean_desc) < 8 then
    raise exception 'A description of at least 8 characters is required.';
  end if;

  select * into booking_row
    from public.bookings
    where id = target_booking_id or reference = target_booking_id;

  if not found then
    raise exception 'Booking not found for ledger adjustment.';
  end if;

  select full_name into admin_name
    from public.profiles
    where id = actor_id;

  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    recorded_by, description, variance, note, operator_name
  )
  values (
    booking_row.id,
    entry_type,
    entry_amount,
    clean_ref,
    entry_status,
    actor_id,
    clean_desc,
    coalesce(entry_variance, 0),
    clean_note,
    coalesce(nullif(admin_name, ''), 'HAMLET administrator')
  )
  returning id into created_id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      'admin',
      'ledger_adjustment_recorded',
      booking_row.reference,
      'Recorded ' || entry_type || ' (' || entry_amount || ' NGN, ' || entry_status || '): ' || clean_desc
    );

  return created_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_payout_status(target_entry_id uuid, next_payout_status text, payout_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_id uuid := (select auth.uid());
  entry_row public.booking_payment_records%rowtype;
  clean_note text := nullif(btrim(coalesce(payout_note, '')), '');
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can update payout statuses.';
  end if;

  if next_payout_status not in ('pending', 'approved', 'paid', 'reversed', 'withheld') then
    raise exception 'Unsupported payout status %.', next_payout_status;
  end if;

  select * into entry_row
    from public.booking_payment_records
    where id = target_entry_id
    for update;

  if not found then
    raise exception 'Ledger entry not found.';
  end if;

  if next_payout_status in ('approved', 'paid')
    and entry_row.beneficiary_user_id is not null
    and not public.is_partner_payout_verified(entry_row.beneficiary_user_id) then
    raise exception 'Complete HAMLET identity verification for this partner before approving or paying this payout.';
  end if;

  update public.booking_payment_records
    set payout_status = next_payout_status,
        status = case when next_payout_status = 'paid' then 'settled' else status end,
        note = coalesce(clean_note, note),
        updated_at = now()
    where id = target_entry_id;

  if entry_row.record_type = 'referral_reward' then
    update public.partner_referral_rewards
      set payout_status = next_payout_status,
          updated_at = now()
      where booking_id = entry_row.booking_id;
  end if;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      'admin',
      'payout_' || next_payout_status,
      entry_row.booking_id,
      entry_row.record_type || ' (' || entry_row.amount || ' NGN) payout → ' || next_payout_status
        || case when clean_note is null then '' else ': ' || clean_note end
    );
end;
$function$;

revoke all on function public.update_payout_status(uuid, text, text) from public, anon;
grant execute on function public.update_payout_status(uuid, text, text) to authenticated, service_role;
revoke all on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) from public, anon;
grant execute on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) to authenticated, service_role;

comment on function public.update_payout_status(uuid, text, text) is null;
comment on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) is null;

drop function if exists public.assert_payout_extension_attribution(text, uuid, integer);
drop function if exists public.is_payout_extension_type(text);

commit;
