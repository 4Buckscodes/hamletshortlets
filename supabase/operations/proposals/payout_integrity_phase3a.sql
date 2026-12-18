-- PROPOSAL ONLY. DO NOT APPLY to HAMLET production from this checkout.
-- This core-only candidate is pinned to the read-only production RPC fingerprints
-- captured on 2026-10-23. It has no owner-agent table, snapshot-column, or ledger-type
-- dependency. Keep this wrapper outside normal migration discovery and use it only
-- after independent review, approval, backup/rollback planning, and a disposable rehearsal.
-- The owner-agent payout capability is a separate guarded proposal.

begin;

do $proposal_preconditions$
declare
  payout_function oid := pg_catalog.to_regprocedure('public.update_payout_status(uuid,text,text)');
  adjustment_function oid := pg_catalog.to_regprocedure('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)');
  payout_owner text;
  adjustment_owner text;
  payout_config text[];
  adjustment_config text[];
  payout_fingerprint text;
  adjustment_fingerprint text;
  payable_constraint text;
  payout_status_constraint text;
  function_is_secdef boolean;
  payout_status_constraint_valid boolean;
  beneficiary_fk_valid boolean;
  required_column record;
begin
  if payout_function is null then
    raise exception 'Precondition failed: update_payout_status(uuid,text,text) is absent; stop and reconcile production drift.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.md5(pg_catalog.regexp_replace(pg_catalog.lower(p.prosrc), '[[:space:]]+', '', 'g'))
    into payout_owner, payout_config, function_is_secdef, payout_fingerprint
  from pg_catalog.pg_proc p
  where p.oid = payout_function;

  if payout_owner <> 'postgres'
    or not function_is_secdef
    or not coalesce(payout_config @> array['search_path=""'], false) then
    raise exception 'Precondition failed: payout function owner, SECURITY DEFINER, or pinned search_path differs from the read-only baseline.';
  end if;

  if payout_fingerprint <> '8b2241e10d59d63b3b3a20c367c07ce1' then
    raise exception 'Precondition failed: update_payout_status body fingerprint changed from the 2026-10-23 production baseline; capture and review the current definition before replacement.';
  end if;

  if not has_function_privilege('authenticated', payout_function, 'EXECUTE')
    or not has_function_privilege('service_role', payout_function, 'EXECUTE')
    or has_function_privilege('anon', payout_function, 'EXECUTE') then
    raise exception 'Precondition failed: payout RPC grants differ from the observed postgres/authenticated/service_role ACL.';
  end if;

  if adjustment_function is null then
    raise exception 'Precondition failed: record_ledger_adjustment signature is absent; stop and reconcile production drift.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.md5(pg_catalog.regexp_replace(pg_catalog.lower(p.prosrc), '[[:space:]]+', '', 'g'))
    into adjustment_owner, adjustment_config, function_is_secdef, adjustment_fingerprint
  from pg_catalog.pg_proc p
  where p.oid = adjustment_function;

  if adjustment_owner <> 'postgres'
    or not function_is_secdef
    or not coalesce(adjustment_config @> array['search_path=""'], false) then
    raise exception 'Precondition failed: manual ledger RPC owner, SECURITY DEFINER, or pinned search_path differs from the reviewed contract.';
  end if;

  if adjustment_fingerprint <> 'c55278f07c52d3cb651cc8ad7766fc88' then
    raise exception 'Precondition failed: record_ledger_adjustment body fingerprint changed from the 2026-10-23 production baseline; capture and review the current definition before replacement.';
  end if;

  if not has_function_privilege('authenticated', adjustment_function, 'EXECUTE')
    or not has_function_privilege('service_role', adjustment_function, 'EXECUTE')
    or has_function_privilege('anon', adjustment_function, 'EXECUTE') then
    raise exception 'Precondition failed: manual ledger RPC grants differ from the observed postgres/authenticated/service_role ACL.';
  end if;

  if pg_catalog.to_regprocedure('public.is_payout_extension_type(text)') is not null
    or pg_catalog.to_regprocedure('public.assert_payout_extension_attribution(text,uuid,integer)') is not null then
    raise exception 'Precondition failed: payout extension hooks already exist; reconcile prior core/extension state instead of applying this production-baseline wrapper.';
  end if;

  if pg_catalog.to_regclass('public.booking_payment_records') is null
    or pg_catalog.to_regclass('public.bookings') is null
    or pg_catalog.to_regclass('public.partner_referrals') is null
    or pg_catalog.to_regclass('public.partner_referral_rewards') is null
    or pg_catalog.to_regclass('public.property_access') is null
    or pg_catalog.to_regclass('public.profiles') is null
    or pg_catalog.to_regclass('public.partner_network_memberships') is null
    or pg_catalog.to_regclass('public.admin_audit_log') is null then
    raise exception 'Precondition failed: one or more established payout, booking, profile, referral, property-access, membership, or audit relations are absent.';
  end if;

  for required_column in
    select * from (values
      ('booking_payment_records', 'id', 'uuid'),
      ('booking_payment_records', 'booking_id', 'text'),
      ('booking_payment_records', 'record_type', 'text'),
      ('booking_payment_records', 'amount', 'int4'),
      ('booking_payment_records', 'status', 'text'),
      ('booking_payment_records', 'payout_status', 'text'),
      ('booking_payment_records', 'beneficiary_user_id', 'uuid'),
      ('booking_payment_records', 'provider_reference', 'text'),
      ('booking_payment_records', 'recorded_by', 'uuid'),
      ('booking_payment_records', 'description', 'text'),
      ('booking_payment_records', 'variance', 'int4'),
      ('booking_payment_records', 'note', 'text'),
      ('booking_payment_records', 'operator_name', 'text'),
      ('booking_payment_records', 'created_at', 'timestamptz'),
      ('booking_payment_records', 'updated_at', 'timestamptz'),
      ('bookings', 'id', 'text'),
      ('bookings', 'reference', 'text'),
      ('bookings', 'status', 'text'),
      ('bookings', 'property_id', 'text'),
      ('bookings', 'accommodation_subtotal', 'int4'),
      ('bookings', 'closing_agent_id', 'uuid'),
      ('bookings', 'direct_referrer_id', 'uuid'),
      ('profiles', 'id', 'uuid'),
      ('profiles', 'full_name', 'text'),
      ('profiles', 'role', 'text'),
      ('profiles', 'account_status', 'text'),
      ('partner_network_memberships', 'user_id', 'uuid'),
      ('partner_network_memberships', 'status', 'text'),
      ('property_access', 'property_id', 'text'),
      ('property_access', 'user_id', 'uuid'),
      ('property_access', 'commission_rate', 'numeric'),
      ('property_access', 'commission_note', 'text'),
      ('property_access', 'granted_at', 'timestamptz'),
      ('property_access', 'revoked_at', 'timestamptz'),
      ('partner_referrals', 'id', 'uuid'),
      ('partner_referrals', 'referrer_partner_id', 'uuid'),
      ('partner_referrals', 'referred_partner_id', 'uuid'),
      ('partner_referrals', 'status', 'text'),
      ('partner_referral_rewards', 'id', 'uuid'),
      ('partner_referral_rewards', 'booking_id', 'text'),
      ('partner_referral_rewards', 'referral_id', 'uuid'),
      ('partner_referral_rewards', 'referrer_partner_id', 'uuid'),
      ('partner_referral_rewards', 'referred_closing_agent_id', 'uuid'),
      ('partner_referral_rewards', 'reward_amount_ngn', 'int4'),
      ('partner_referral_rewards', 'payout_status', 'text'),
      ('admin_audit_log', 'actor_id', 'uuid'),
      ('admin_audit_log', 'actor_role', 'text'),
      ('admin_audit_log', 'action', 'text'),
      ('admin_audit_log', 'target', 'text'),
      ('admin_audit_log', 'detail', 'text')
    ) as required(table_name, column_name, udt_name)
  loop
    if not exists (
      select 1
      from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = required_column.table_name
        and c.column_name = required_column.column_name
        and c.udt_name = required_column.udt_name
    ) then
      raise exception 'Precondition failed: required public.%.% column is absent or has unexpected type (expected %).',
        required_column.table_name, required_column.column_name, required_column.udt_name;
    end if;
  end loop;

  select pg_catalog.pg_get_constraintdef(c.oid)
    into payable_constraint
  from pg_catalog.pg_constraint c
  where c.conrelid = 'public.booking_payment_records'::regclass
    and c.conname = 'booking_payment_records_type_check'
    and c.contype = 'c'
    and c.convalidated;

  if payable_constraint is null
    or position('accommodation_revenue' in payable_constraint) = 0
    or position('mandatory_charges' in payable_constraint) = 0
    or position('partner_commission' in payable_constraint) = 0
    or position('closing_agent_commission' in payable_constraint) = 0
    or position('referral_reward' in payable_constraint) = 0 then
    raise exception 'Precondition failed: validated ledger type constraint does not contain all five established core payout types.';
  end if;

  select pg_catalog.pg_get_constraintdef(c.oid), c.convalidated
    into payout_status_constraint, payout_status_constraint_valid
  from pg_catalog.pg_constraint c
  where c.conrelid = 'public.booking_payment_records'::regclass
    and c.conname = 'booking_payment_records_payout_status_check'
    and c.contype = 'c';

  if payout_status_constraint is null
    or not coalesce(payout_status_constraint_valid, false)
    or position('not_applicable' in payout_status_constraint) = 0
    or position('pending' in payout_status_constraint) = 0
    or position('approved' in payout_status_constraint) = 0
    or position('paid' in payout_status_constraint) = 0
    or position('reversed' in payout_status_constraint) = 0
    or position('withheld' in payout_status_constraint) = 0 then
    raise exception 'Precondition failed: validated payout_status constraint is absent or differs from the observed state family.';
  end if;

  select exists (
    select 1
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a
      on a.attrelid = c.conrelid and a.attname = 'beneficiary_user_id'
    where c.conrelid = 'public.booking_payment_records'::regclass
      and c.confrelid = 'public.profiles'::regclass
      and c.contype = 'f'
      and c.convalidated
      and a.attnum = any (c.conkey)
      and c.confdeltype = 'n'
  ) into beneficiary_fk_valid;

  if not beneficiary_fk_valid then
    raise exception 'Precondition failed: beneficiary_user_id must retain its validated profiles foreign key with ON DELETE SET NULL.';
  end if;

  if pg_catalog.to_regprocedure('auth.uid()') is null
    or pg_catalog.to_regprocedure('public.has_role(text)') is null
    or pg_catalog.to_regprocedure('public.is_account_active()') is null
    or pg_catalog.to_regprocedure('public.is_partner_payout_verified(uuid)') is null then
    raise exception 'Precondition failed: auth.uid, active-admin authorization, or payout identity-verification helper is absent.';
  end if;
end;
$proposal_preconditions$;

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


do $proposal_postconditions$
declare
  payout_function oid := pg_catalog.to_regprocedure('public.update_payout_status(uuid,text,text)');
  adjustment_function oid := pg_catalog.to_regprocedure('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)');
  payout_owner text;
  adjustment_owner text;
  payout_config text[];
  adjustment_config text[];
  payout_is_secdef boolean;
  adjustment_is_secdef boolean;
  payout_definition text;
  adjustment_definition text;
  extension_type_definition text;
  extension_attribution_definition text;
  booking_lock_position integer;
  referral_lock_position integer;
  ledger_lock_position integer;
begin
  if payout_function is null or adjustment_function is null then
    raise exception 'Postcondition failed: a protected payout or manual ledger RPC signature disappeared.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into payout_owner, payout_config, payout_is_secdef, payout_definition
  from pg_catalog.pg_proc p
  where p.oid = payout_function;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into adjustment_owner, adjustment_config, adjustment_is_secdef, adjustment_definition
  from pg_catalog.pg_proc p
  where p.oid = adjustment_function;

  if payout_owner <> 'postgres'
    or not payout_is_secdef
    or not coalesce(payout_config @> array['search_path=""'], false)
    or not has_function_privilege('authenticated', payout_function, 'EXECUTE')
    or not has_function_privilege('service_role', payout_function, 'EXECUTE')
    or has_function_privilege('anon', payout_function, 'EXECUTE') then
    raise exception 'Postcondition failed: payout function owner, security settings, or grants changed unexpectedly.';
  end if;

  if adjustment_owner <> 'postgres'
    or not adjustment_is_secdef
    or not coalesce(adjustment_config @> array['search_path=""'], false)
    or not has_function_privilege('authenticated', adjustment_function, 'EXECUTE')
    or not has_function_privilege('service_role', adjustment_function, 'EXECUTE')
    or has_function_privilege('anon', adjustment_function, 'EXECUTE') then
    raise exception 'Postcondition failed: manual ledger RPC owner, security settings, or grants changed unexpectedly.';
  end if;

  if position('A payout can only be approved after the booking stay is completed.' in payout_definition) = 0
    or position('A commission payout requires its attributed beneficiary.' in payout_definition) = 0
    or position('Complete HAMLET identity verification' in payout_definition) = 0
    or position('A paid payout is terminal and cannot change to another payout status.' in payout_definition) = 0
    or position('Beneficiary-backed commissions must be created by their verified attribution workflow' in adjustment_definition) = 0
    or position('public.is_payout_extension_type' in payout_definition) = 0
    or position('public.assert_payout_extension_attribution' in payout_definition) = 0
    or position('owner_agent' in lower(payout_definition)) > 0
    or position('owner_agent' in lower(adjustment_definition)) > 0 then
    raise exception 'Postcondition failed: a required core guard is absent or the core RPC acquired an owner-agent schema/type dependency.';
  end if;

  select pg_catalog.pg_get_functiondef(p.oid)
    into extension_type_definition
  from pg_catalog.pg_proc p
  where p.oid = pg_catalog.to_regprocedure('public.is_payout_extension_type(text)');

  select pg_catalog.pg_get_functiondef(p.oid)
    into extension_attribution_definition
  from pg_catalog.pg_proc p
  where p.oid = pg_catalog.to_regprocedure('public.assert_payout_extension_attribution(text,uuid,integer)');

  if extension_type_definition is null
    or position('select false' in lower(extension_type_definition)) = 0
    or extension_attribution_definition is null
    or position('Payout extension attribution handler is not installed.' in extension_attribution_definition) = 0
    or has_function_privilege('anon', 'public.is_payout_extension_type(text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.assert_payout_extension_attribution(text,uuid,integer)', 'EXECUTE') then
    raise exception 'Postcondition failed: core payout extension hooks are not private and default-deny.';
  end if;

  booking_lock_position := position('from public.bookings b' in lower(payout_definition));
  referral_lock_position := position('from public.partner_referral_rewards r' in lower(payout_definition));
  ledger_lock_position := position(
    'from public.booking_payment_records r' || chr(10)
      || '  where r.id = target_entry_id' || chr(10)
      || '  for update'
    in lower(payout_definition)
  );
  if booking_lock_position = 0
    or referral_lock_position <= booking_lock_position
    or ledger_lock_position <= referral_lock_position then
    raise exception 'Postcondition failed: payout row lock order is not booking → referral reward → ledger.';
  end if;
end;
$proposal_postconditions$;

commit;
