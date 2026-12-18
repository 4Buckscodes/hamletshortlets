-- Phase 3B core payout hardening.
-- This migration depends only on the established payout schema and ledger types.
-- The optional owner-agent payout capability is installed by a separate guarded
-- proposal under supabase/operations/proposals/.

create or replace function public.record_ledger_adjustment(
  target_booking_id text,
  entry_type text,
  entry_amount integer,
  entry_status text,
  entry_description text,
  provider_ref text default null,
  entry_variance integer default 0,
  entry_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  admin_name text;
  booking_row public.bookings%rowtype;
  created_id uuid;
  clean_desc text := btrim(coalesce(entry_description, ''));
  clean_note text := nullif(btrim(coalesce(entry_note, '')), '');
  clean_ref text := nullif(btrim(coalesce(provider_ref, '')), '');
begin
  if actor_id is null
    or not public.has_role('admin')
    or not public.is_account_active() then
    raise exception 'Only active administrators can record manual ledger entries.';
  end if;

  if entry_type in (
    'partner_commission',
    'closing_agent_commission',
    'referral_reward'
  ) then
    raise exception 'Beneficiary-backed commissions must be created by their verified attribution workflow, not a manual ledger adjustment.';
  end if;

  -- Owner settlement lines are payable. Only the booking payment workflow may create them,
  -- so a manual entry can never become a payout (a duplicate or inflated settlement).
  if entry_type in ('accommodation_revenue', 'mandatory_charges') then
    raise exception 'Owner settlement lines are created by the booking payment workflow, not a manual ledger adjustment.';
  end if;

  if entry_type is null or entry_type not in (
    'guest_charge', 'guest_service_fee',
    'provider_charge', 'hamlet_allocation',
    'payment_reserve', 'international_buffer', 'deposit_hold',
    'caution_refund', 'caution_deduction', 'commission_reversal',
    'referral_reversal', 'refund'
  ) then
    raise exception 'Unsupported ledger entry type %.', entry_type;
  end if;

  if entry_status is null
    or entry_status not in ('recorded', 'reconciled', 'settled', 'pending', 'flagged') then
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

  -- Manual adjustments deliberately do not accept or infer a beneficiary.
  -- Payoutable commission rows can only be created by their verified workflows.
  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    recorded_by, description, variance, note, operator_name
  )
  values (
    booking_row.id, entry_type, entry_amount, clean_ref, entry_status,
    actor_id, btrim(entry_description), coalesce(entry_variance, 0), clean_note,
    coalesce(nullif(admin_name, ''), 'HAMLET administrator')
  )
  returning id into created_id;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'admin', 'ledger_adjustment_recorded', booking_row.reference,
    'Recorded ' || entry_type || ' (' || entry_amount || ' NGN, '
      || entry_status || '): ' || btrim(entry_description)
  );

  return created_id;
end;
$function$;

-- Preserve existing service_role execution while removing implicit PUBLIC/anon
-- access. The SECURITY DEFINER function still authorizes active admins at runtime.
revoke all on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text)
  from public, anon;
grant execute on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text)
  to authenticated;

-- A deliberately generic, default-deny hook lets a separately reviewed payout
-- extension add one type without making the core function depend on its schema.
-- Preserve an already-installed, reviewed extension when this core migration or
-- its proposal wrapper is re-run; reject half-installed or unsafe hook pairs.
do $payout_extension_hook_contract$
declare
  type_hook oid := pg_catalog.to_regprocedure('public.is_payout_extension_type(text)');
  attribution_hook oid := pg_catalog.to_regprocedure('public.assert_payout_extension_attribution(text,uuid,integer)');
  hook_owner text;
  hook_config text[];
  hook_security_definer boolean;
  hook_return_type text;
begin
  if (type_hook is null) is distinct from (attribution_hook is null) then
    raise exception 'Precondition failed: payout extension hooks are incomplete; reconcile the payout extension before applying core hardening.';
  end if;

  if type_hook is null then
    execute $create_type_hook$
      create function public.is_payout_extension_type(p_record_type text)
      returns boolean
      language sql
      immutable
      security definer
      set search_path = ''
      as $function$
        select false;
      $function$;
    $create_type_hook$;

    execute $create_attribution_hook$
      create function public.assert_payout_extension_attribution(
        p_booking_id text,
        p_beneficiary_user_id uuid,
        p_amount integer
      )
      returns void
      language plpgsql
      security definer
      set search_path = ''
      as $function$
      begin
        raise exception 'Payout extension attribution handler is not installed.';
      end;
      $function$;
    $create_attribution_hook$;
  else
    select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
           pg_catalog.format_type(p.prorettype, null)
      into hook_owner, hook_config, hook_security_definer, hook_return_type
    from pg_catalog.pg_proc p
    where p.oid = type_hook;

    if hook_owner <> 'postgres'
      or not hook_security_definer
      or not coalesce(hook_config @> array['search_path=""'], false)
      or hook_return_type <> 'boolean' then
      raise exception 'Precondition failed: existing payout type extension hook owner, return type, SECURITY DEFINER, or pinned search_path is unexpected.';
    end if;

    select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
           pg_catalog.format_type(p.prorettype, null)
      into hook_owner, hook_config, hook_security_definer, hook_return_type
    from pg_catalog.pg_proc p
    where p.oid = attribution_hook;

    if hook_owner <> 'postgres'
      or not hook_security_definer
      or not coalesce(hook_config @> array['search_path=""'], false)
      or hook_return_type <> 'void' then
      raise exception 'Precondition failed: existing payout attribution extension hook owner, return type, SECURITY DEFINER, or pinned search_path is unexpected.';
    end if;
  end if;
end;
$payout_extension_hook_contract$;

-- The nested hooks are callable by the postgres-owned SECURITY DEFINER payout RPC,
-- not by API roles. Their owner retains implicit EXECUTE.
revoke all on function public.is_payout_extension_type(text) from public, anon, authenticated, service_role;
revoke all on function public.assert_payout_extension_attribution(text, uuid, integer) from public, anon, authenticated, service_role;

create or replace function public.update_payout_status(
  target_entry_id uuid,
  next_payout_status text,
  payout_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  booking_key text;
  preview_record_type text;
  preview_beneficiary_user_id uuid;
  booking_row public.bookings%rowtype;
  entry_row public.booking_payment_records%rowtype;
  referral_reward_row public.partner_referral_rewards%rowtype;
  referral_reward_found boolean := false;
  extension_payout_type boolean := false;
  clean_note text := nullif(btrim(coalesce(payout_note, '')), '');
begin
  if actor_id is null
    or not public.has_role('admin')
    or not public.is_account_active() then
    raise exception 'Only active administrators can update payout statuses.';
  end if;

  if next_payout_status is null
    or next_payout_status not in ('pending', 'approved', 'paid', 'reversed', 'withheld') then
    raise exception 'Unsupported payout status %.', next_payout_status;
  end if;

  -- Read only enough to locate the parent booking. Lock order is booking first,
  -- then (for referral rewards) reward row, then payout ledger row. Booking
  -- completion, cancellation, refund, and payment confirmation use the booking
  -- row as their serialization point before touching the related ledger.
  select r.booking_id, r.record_type, r.beneficiary_user_id
    into booking_key, preview_record_type, preview_beneficiary_user_id
  from public.booking_payment_records r
  where r.id = target_entry_id;

  if not found then
    raise exception 'Ledger entry not found.';
  end if;

  select * into booking_row
  from public.bookings b
  where b.id = booking_key
  for update;

  if not found then
    raise exception 'Booking not found for payout entry.';
  end if;

  -- reverse_booking_commissions_and_referrals locks a referral-reward row before
  -- the matching referral ledger row. Keep the same order so concurrent payout,
  -- completion, cancellation, and refund paths cannot invert these locks.
  if preview_record_type = 'referral_reward' then
    select * into referral_reward_row
    from public.partner_referral_rewards r
    where r.booking_id = booking_key
    for update;
    referral_reward_found := found;
  end if;

  select * into entry_row
  from public.booking_payment_records r
  where r.id = target_entry_id
  for update;

  if not found then
    raise exception 'Ledger entry not found.';
  end if;

  if entry_row.booking_id is distinct from booking_row.id
    or entry_row.record_type is distinct from preview_record_type
    or entry_row.beneficiary_user_id is distinct from preview_beneficiary_user_id then
    raise exception 'Payout entry changed while acquiring locks; retry the request.';
  end if;

  extension_payout_type := public.is_payout_extension_type(entry_row.record_type);

  if entry_row.record_type not in (
    'accommodation_revenue',
    'mandatory_charges',
    'partner_commission',
    'closing_agent_commission',
    'referral_reward'
  ) and not extension_payout_type then
    raise exception 'Only supported owner settlements and attributable commission ledger types can enter payout.';
  end if;

  -- Paid is terminal through this ordinary updater. A repeated paid request is
  -- idempotent; no intermediate state can make a later reversal possible.
  if entry_row.payout_status = 'paid' then
    if next_payout_status <> 'paid' then
      raise exception 'A paid payout is terminal and cannot change to another payout status.';
    end if;
    return;
  end if;

  -- Reversed is also terminal through this ordinary updater: a reversal (cancellation,
  -- refund) must not be undone by moving the same line back to approved or paid.
  if entry_row.payout_status = 'reversed' then
    if next_payout_status <> 'reversed' then
      raise exception 'A reversed payout is terminal and cannot change to another payout status.';
    end if;
    return;
  end if;

  if next_payout_status in ('approved', 'paid') then
    if booking_row.status <> 'completed' then
      raise exception 'A payout can only be approved after the booking stay is completed.';
    end if;

    if entry_row.amount is null or entry_row.amount <= 0 then
      raise exception 'A payout must have a positive ledger amount.';
    end if;

    -- Owner settlement lines intentionally have no partner beneficiary in the
    -- existing ledger contract. Reject unexpected attribution rather than treating
    -- it as a verified recipient.
    if entry_row.record_type in ('accommodation_revenue', 'mandatory_charges')
      and entry_row.beneficiary_user_id is not null then
      raise exception 'Owner settlement lines cannot carry an unvalidated partner beneficiary.';
    end if;

    -- The booking row is locked above, so concurrent approvals serialize here.
    if entry_row.record_type in ('accommodation_revenue', 'mandatory_charges')
      and exists (
        select 1
        from public.booking_payment_records o
        where o.booking_id = entry_row.booking_id
          and o.record_type = entry_row.record_type
          and o.id <> entry_row.id
          and o.payout_status in ('approved', 'paid')
      ) then
      raise exception 'Another % settlement line for this booking is already approved or paid.', entry_row.record_type;
    end if;

    if entry_row.record_type in (
      'partner_commission', 'closing_agent_commission', 'referral_reward'
    ) or extension_payout_type then
      if entry_row.beneficiary_user_id is null then
        raise exception 'A commission payout requires its attributed beneficiary.';
      end if;

      if not public.is_partner_payout_verified(entry_row.beneficiary_user_id) then
        raise exception 'Complete HAMLET identity verification for this partner before approving or paying this payout.';
      end if;

      if not exists (
        select 1
        from public.profiles p
        where p.id = entry_row.beneficiary_user_id
          and p.account_status = 'active'
          and (
            p.role in ('partner', 'admin')
            or exists (
              select 1
              from public.partner_network_memberships m
              where m.user_id = p.id and m.status = 'active'
            )
          )
      ) then
        raise exception 'The commission beneficiary is not an active, eligible HAMLET partner.';
      end if;

      case entry_row.record_type
        when 'partner_commission' then
          if not exists (
            select 1
            from public.property_access pa
            join public.profiles p on p.id = pa.user_id
            where pa.property_id = booking_row.property_id
              and pa.user_id = entry_row.beneficiary_user_id
              and pa.commission_rate > 0
              and length(btrim(coalesce(pa.commission_note, ''))) >= 8
              and pa.granted_at <= entry_row.created_at
              and (pa.revoked_at is null or pa.revoked_at >= entry_row.created_at)
              and entry_row.amount = round(booking_row.accommodation_subtotal * pa.commission_rate)::integer
              and entry_row.note is not distinct from pa.commission_note
              and p.account_status = 'active'
          ) then
            raise exception 'Partner commission beneficiary does not match an eligible written property-access commission for this booking.';
          end if;

        when 'closing_agent_commission' then
          if booking_row.closing_agent_id is distinct from entry_row.beneficiary_user_id then
            raise exception 'Closing-agent commission beneficiary must match the booking closing agent.';
          end if;

        when 'referral_reward' then
          if not referral_reward_found
            or referral_reward_row.referrer_partner_id is distinct from entry_row.beneficiary_user_id
            or referral_reward_row.booking_id is distinct from booking_row.id
            or referral_reward_row.reward_amount_ngn <> entry_row.amount
            or referral_reward_row.reward_amount_ngn <= 0
            or referral_reward_row.payout_status is distinct from entry_row.payout_status
            or referral_reward_row.payout_status in ('activated_no_payout', 'reversed')
            or booking_row.direct_referrer_id is distinct from entry_row.beneficiary_user_id
            or not exists (
              select 1
              from public.partner_referrals pr
              join public.profiles referred on referred.id = pr.referred_partner_id
              where pr.id = referral_reward_row.referral_id
                and pr.referrer_partner_id = entry_row.beneficiary_user_id
                and pr.referred_partner_id = referral_reward_row.referred_closing_agent_id
                and pr.status in ('active', 'expired')
                and referred.account_status = 'active'
                and (
                  referred.role in ('partner', 'admin')
                  or exists (
                    select 1
                    from public.partner_network_memberships m
                    where m.user_id = referred.id and m.status = 'active'
                  )
                )
            ) then
            raise exception 'Referral reward beneficiary does not match an eligible, completed-booking referral reward.';
          end if;

        else
          -- Optional extension attribution is default-deny in core. Only a
          -- separately guarded extension may implement this private hook.
          perform public.assert_payout_extension_attribution(
            entry_row.booking_id,
            entry_row.beneficiary_user_id,
            entry_row.amount
          );
      end case;
    end if;
  end if;

  update public.booking_payment_records
  set payout_status = next_payout_status,
      status = case when next_payout_status = 'paid' then 'settled' else status end,
      updated_at = now()
  where id = target_entry_id;

  if entry_row.record_type = 'referral_reward' and referral_reward_found then
    update public.partner_referral_rewards
    set payout_status = next_payout_status,
        updated_at = now()
    where id = referral_reward_row.id;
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

-- Preserve the observed service_role path, permit the authenticated admin RPC,
-- and remove inherited PUBLIC/anon execution. Runtime authorization remains active-admin only.
revoke all on function public.update_payout_status(uuid, text, text) from public, anon;
grant execute on function public.update_payout_status(uuid, text, text) to authenticated;

comment on function public.update_payout_status(uuid, text, text) is
  'Core active-admin payout updater. Only established owner settlements and attributable commission lines are payable. Approval/payment require a completed booking and verified matching beneficiary; paid and reversed are terminal through this RPC. The payout note is recorded in the audit log, not on the ledger row. Extension types require a private, separately installed attribution handler.';

comment on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) is
  'Active-admin, audit-logged manual accounting entry. Payable lines (commissions and owner settlements) are created only by their verified workflows.';

comment on function public.is_payout_extension_type(text) is
  'Private default-deny hook for independently reviewed payout extensions; false in the core schema unless a guarded extension replaces it.';

comment on function public.assert_payout_extension_attribution(text, uuid, integer) is
  'Private default-deny attribution hook for independently reviewed payout extensions.';
