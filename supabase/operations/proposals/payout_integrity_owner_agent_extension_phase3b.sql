-- PROPOSAL ONLY. DO NOT APPLY to HAMLET production from this checkout.
-- Owner-agent payout support is deliberately separate from core payout hardening.
-- This file changes only the private payout-type/attribution hooks. It does not
-- create owner-agent tables, snapshots, ledger types, or triggers; the complete
-- owner-agent offer/agreement/snapshot migration family must already be present.
-- Rehearse and approve the dependency family and this extension together before use.

begin;

do $owner_agent_preconditions$
declare
  payout_function oid := pg_catalog.to_regprocedure('public.update_payout_status(uuid,text,text)');
  adjustment_function oid := pg_catalog.to_regprocedure('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)');
  type_hook oid := pg_catalog.to_regprocedure('public.is_payout_extension_type(text)');
  attribution_hook oid := pg_catalog.to_regprocedure('public.assert_payout_extension_attribution(text,uuid,integer)');
  payout_owner text;
  payout_config text[];
  payout_is_secdef boolean;
  payout_definition text;
  adjustment_owner text;
  adjustment_config text[];
  adjustment_is_secdef boolean;
  adjustment_definition text;
  hook_owner text;
  hook_config text[];
  hook_is_secdef boolean;
  hook_return_type text;
  hook_source text;
  offers_rls boolean;
  constraint_definition text;
  constraint_valid boolean;
  required_column record;
  required_fk record;
  required_constraint record;
  required_token text;
  required_index record;
  required_trigger record;
  required_function record;
begin
  if payout_function is null or adjustment_function is null then
    raise exception 'Precondition failed: core payout RPCs are absent; apply and reconcile core payout hardening before the owner-agent extension.';
  end if;

  if type_hook is null or attribution_hook is null then
    raise exception 'Precondition failed: core payout extension hooks are absent; this extension cannot run independently of the core migration.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into payout_owner, payout_config, payout_is_secdef, payout_definition
  from pg_catalog.pg_proc p
  where p.oid = payout_function;

  if payout_owner <> 'postgres'
    or not payout_is_secdef
    or not coalesce(payout_config @> array['search_path=""'], false)
    or position('public.is_payout_extension_type' in payout_definition) = 0
    or position('public.assert_payout_extension_attribution' in payout_definition) = 0
    or not has_function_privilege('authenticated', payout_function, 'EXECUTE')
    or not has_function_privilege('service_role', payout_function, 'EXECUTE')
    or has_function_privilege('anon', payout_function, 'EXECUTE') then
    raise exception 'Precondition failed: core payout updater owner/security/grants or private extension-hook call sites differ from the reviewed core contract.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into adjustment_owner, adjustment_config, adjustment_is_secdef, adjustment_definition
  from pg_catalog.pg_proc p
  where p.oid = adjustment_function;

  if adjustment_owner <> 'postgres'
    or not adjustment_is_secdef
    or not coalesce(adjustment_config @> array['search_path=""'], false)
    or not has_function_privilege('authenticated', adjustment_function, 'EXECUTE')
    or has_function_privilege('anon', adjustment_function, 'EXECUTE') then
    raise exception 'Precondition failed: core manual-adjustment RPC owner, security settings, or grants differ from the reviewed contract.';
  end if;

  if position('partner_commission' in adjustment_definition) = 0
    or position('closing_agent_commission' in adjustment_definition) = 0
    or position('referral_reward' in adjustment_definition) = 0
    or position('owner_agent_deal_commission' in lower(adjustment_definition)) > 0 then
    raise exception 'Precondition failed: manual commission adjustments are not fail-closed in the core ledger RPC.';
  end if;

  if pg_catalog.to_regclass('public.owner_agent_deal_offers') is null
    or pg_catalog.to_regclass('public.bookings') is null
    or pg_catalog.to_regclass('public.booking_payment_records') is null
    or pg_catalog.to_regclass('public.profiles') is null
    or pg_catalog.to_regclass('public.properties') is null then
    raise exception 'Precondition failed: owner-agent offer, booking snapshot, ledger, profile, or property relation is absent; reconcile the owner-agent schema family first.';
  end if;

  select c.relrowsecurity
    into offers_rls
  from pg_catalog.pg_class c
  where c.oid = 'public.owner_agent_deal_offers'::regclass;

  if not coalesce(offers_rls, false) then
    raise exception 'Precondition failed: owner_agent_deal_offers must retain row-level security.';
  end if;

  for required_column in
    select * from (values
      ('owner_agent_deal_offers', 'id', 'uuid'),
      ('owner_agent_deal_offers', 'property_id', 'text'),
      ('owner_agent_deal_offers', 'created_by', 'uuid'),
      ('owner_agent_deal_offers', 'target_agent_id', 'uuid'),
      ('owner_agent_deal_offers', 'commission_type', 'text'),
      ('owner_agent_deal_offers', 'commission_rate_bps', 'int4'),
      ('owner_agent_deal_offers', 'fixed_amount_ngn', 'int4'),
      ('owner_agent_deal_offers', 'status', 'text'),
      ('owner_agent_deal_offers', 'terms_note', 'text'),
      ('owner_agent_deal_offers', 'expires_at', 'timestamptz'),
      ('owner_agent_deal_offers', 'accepted_by', 'uuid'),
      ('owner_agent_deal_offers', 'accepted_at', 'timestamptz'),
      ('bookings', 'id', 'text'),
      ('bookings', 'property_id', 'text'),
      ('bookings', 'closing_agent_id', 'uuid'),
      ('bookings', 'accommodation_subtotal', 'int4'),
      ('bookings', 'closing_agent_commission_ngn', 'int4'),
      ('bookings', 'owner_agent_deal_id', 'uuid'),
      ('bookings', 'owner_agent_deal_agent_id', 'uuid'),
      ('bookings', 'owner_agent_deal_commission_type', 'text'),
      ('bookings', 'owner_agent_deal_commission_rate_bps', 'int4'),
      ('bookings', 'owner_agent_deal_fixed_amount_ngn', 'int4'),
      ('bookings', 'owner_agent_deal_commission_ngn', 'int4'),
      ('bookings', 'owner_agent_deal_accepted_at', 'timestamptz'),
      ('booking_payment_records', 'id', 'uuid'),
      ('booking_payment_records', 'booking_id', 'text'),
      ('booking_payment_records', 'record_type', 'text'),
      ('booking_payment_records', 'amount', 'int4'),
      ('booking_payment_records', 'beneficiary_user_id', 'uuid'),
      ('booking_payment_records', 'payout_status', 'text')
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
      raise exception 'Precondition failed: owner-agent dependency column public.%.% is absent or has unexpected type (expected %).',
        required_column.table_name, required_column.column_name, required_column.udt_name;
    end if;
  end loop;

  for required_fk in
    select * from (values
      ('owner_agent_deal_offers', 'property_id', 'properties', 'id'),
      ('owner_agent_deal_offers', 'created_by', 'profiles', 'id'),
      ('owner_agent_deal_offers', 'target_agent_id', 'profiles', 'id'),
      ('owner_agent_deal_offers', 'accepted_by', 'profiles', 'id'),
      ('bookings', 'owner_agent_deal_id', 'owner_agent_deal_offers', 'id'),
      ('bookings', 'owner_agent_deal_agent_id', 'profiles', 'id')
    ) as required(table_name, column_name, referenced_table, referenced_column)
  loop
    if not exists (
      select 1
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute source_column
        on source_column.attrelid = c.conrelid
       and source_column.attname = required_fk.column_name
      join pg_catalog.pg_attribute target_column
        on target_column.attrelid = c.confrelid
       and target_column.attname = required_fk.referenced_column
      where c.conrelid = pg_catalog.to_regclass('public.' || required_fk.table_name)
        and c.confrelid = pg_catalog.to_regclass('public.' || required_fk.referenced_table)
        and c.contype = 'f'
        and c.convalidated
        and c.conkey = array[source_column.attnum]::smallint[]
        and c.confkey = array[target_column.attnum]::smallint[]
    ) then
      raise exception 'Precondition failed: expected validated foreign key public.%.% → public.%.% is absent.',
        required_fk.table_name, required_fk.column_name, required_fk.referenced_table, required_fk.referenced_column;
    end if;
  end loop;

  for required_constraint in
    select * from (values
      ('owner_agent_deal_offers', 'owner_agent_deal_offer_terms_valid', array['commission_type', 'commission_rate_bps', 'fixed_amount_ngn']::text[]),
      ('owner_agent_deal_offers', 'owner_agent_deal_offer_acceptance_consistent', array['status', 'accepted_by', 'accepted_at']::text[]),
      ('bookings', 'bookings_owner_agent_deal_terms_check', array['owner_agent_deal_id', 'owner_agent_deal_agent_id', 'owner_agent_deal_commission_type', 'owner_agent_deal_commission_rate_bps', 'owner_agent_deal_fixed_amount_ngn', 'owner_agent_deal_commission_ngn', 'owner_agent_deal_accepted_at']::text[]),
      ('booking_payment_records', 'booking_payment_records_type_check', array['accommodation_revenue', 'mandatory_charges', 'partner_commission', 'closing_agent_commission', 'referral_reward', 'owner_agent_deal_commission']::text[])
    ) as required(table_name, constraint_name, tokens)
  loop
    select pg_catalog.pg_get_constraintdef(c.oid), c.convalidated
      into constraint_definition, constraint_valid
    from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.' || required_constraint.table_name)
      and c.conname = required_constraint.constraint_name
      and c.contype = 'c';

    if constraint_definition is null or not coalesce(constraint_valid, false) then
      raise exception 'Precondition failed: required validated constraint public.%.% is absent.',
        required_constraint.table_name, required_constraint.constraint_name;
    end if;

    foreach required_token in array required_constraint.tokens loop
      if position(required_token in lower(constraint_definition)) = 0 then
        raise exception 'Precondition failed: constraint public.%.% does not contain required term %.',
          required_constraint.table_name, required_constraint.constraint_name, required_token;
      end if;
    end loop;
  end loop;

  for required_index in
    select * from (values
      ('owner_agent_deal_offers_property_status_idx', 'owner_agent_deal_offers', array['property_id', 'status', 'created_at']::text[], false),
      ('booking_payment_records_owner_agent_deal_once_idx', 'booking_payment_records', array['booking_id', 'record_type', 'owner_agent_deal_commission']::text[], true)
    ) as required(index_name, table_name, tokens, must_be_unique)
  loop
    if not exists (
      select 1
      from pg_catalog.pg_index i
      join pg_catalog.pg_class idx on idx.oid = i.indexrelid
      where idx.relname = required_index.index_name
        and i.indrelid = pg_catalog.to_regclass('public.' || required_index.table_name)
        and i.indisvalid
        and (not required_index.must_be_unique or i.indisunique)
        and (required_index.index_name <> 'booking_payment_records_owner_agent_deal_once_idx' or i.indpred is not null)
        and not exists (
          select 1 from unnest(required_index.tokens) token
          where position(token in lower(pg_catalog.pg_get_indexdef(i.indexrelid))) = 0
        )
    ) then
      raise exception 'Precondition failed: required owner-agent index % is absent, invalid, or has unexpected keys/predicate.',
        required_index.index_name;
    end if;
  end loop;

  for required_trigger in
    select * from (values
      ('z9_apply_owner_agent_deal_to_booking', 'bookings', 'public.apply_owner_agent_deal_to_booking()', 'before insert on public.bookings'),
      ('booking_owner_agent_deal_snapshot_immutable', 'bookings', 'public.prevent_owner_agent_deal_snapshot_mutation()', 'before update on public.bookings'),
      ('booking_payment_net_owner_agent_deal', 'booking_payment_records', 'public.net_owner_accommodation_ledger_for_agent_deal()', 'before insert on public.booking_payment_records'),
      ('booking_payment_record_owner_agent_deal_payout', 'booking_payment_records', 'public.record_owner_agent_deal_payout()', 'after insert on public.booking_payment_records'),
      ('booking_reverse_owner_agent_deal_payout', 'bookings', 'public.reverse_owner_agent_deal_payout_on_booking_exit()', 'after update of status on public.bookings')
    ) as required(trigger_name, table_name, trigger_function, event_fragment)
  loop
    if not exists (
      select 1
      from pg_catalog.pg_trigger t
      where t.tgname = required_trigger.trigger_name
        and t.tgrelid = pg_catalog.to_regclass('public.' || required_trigger.table_name)
        and t.tgfoid = pg_catalog.to_regprocedure(required_trigger.trigger_function)
        and not t.tgisinternal
        and t.tgenabled <> 'D'
        and position(required_trigger.event_fragment in lower(pg_catalog.pg_get_triggerdef(t.oid))) > 0
    ) then
      raise exception 'Precondition failed: required enabled trigger % is missing or detached from its expected table/event/function.',
        required_trigger.trigger_name;
    end if;
  end loop;

  for required_function in
    select * from (values
      ('public.accept_owner_agent_deal_offer(uuid)', true),
      ('public.apply_owner_agent_deal_to_booking()', true),
      ('public.prevent_owner_agent_deal_snapshot_mutation()', true),
      ('public.net_owner_accommodation_ledger_for_agent_deal()', true),
      ('public.record_owner_agent_deal_payout()', true),
      ('public.reverse_owner_agent_deal_payout_on_booking_exit()', true),
      ('public.multiply_ngn_bps(integer,integer)', false)
    ) as required(signature, must_be_security_definer)
  loop
    if pg_catalog.to_regprocedure(required_function.signature) is null then
      raise exception 'Precondition failed: required owner-agent workflow/helper % is absent.', required_function.signature;
    end if;

    select pg_catalog.pg_get_userbyid(p.proowner), p.prosecdef, p.proconfig
      into hook_owner, hook_is_secdef, hook_config
    from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure(required_function.signature);

    if hook_owner <> 'postgres'
      or (required_function.must_be_security_definer and not hook_is_secdef)
      or not coalesce(hook_config @> array['search_path=""'], false) then
      raise exception 'Precondition failed: required owner-agent workflow/helper % does not retain its reviewed security/search_path settings.',
        required_function.signature;
    end if;
  end loop;

  if pg_catalog.to_regprocedure('public.is_partner_payout_verified(uuid)') is null
    or pg_catalog.to_regprocedure('public.has_role(text)') is null
    or pg_catalog.to_regprocedure('public.is_account_active()') is null then
    raise exception 'Precondition failed: active-admin or payout identity-verification helpers required by core are absent.';
  end if;
end;
$owner_agent_preconditions$;

create or replace function public.is_payout_extension_type(p_record_type text)
returns boolean
language sql
immutable
security definer
set search_path = ''
as $function$
  select coalesce(p_record_type = 'owner_agent_deal_commission', false);
$function$;

create or replace function public.assert_payout_extension_attribution(
  p_booking_id text,
  p_beneficiary_user_id uuid,
  p_amount integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  booking_row public.bookings%rowtype;
  offer_row public.owner_agent_deal_offers%rowtype;
  expected_amount integer;
begin
  if not public.is_payout_extension_type('owner_agent_deal_commission') then
    raise exception 'Owner-agent payout type is not enabled by the extension.';
  end if;

  select * into booking_row
  from public.bookings b
  where b.id = p_booking_id;

  if not found then
    raise exception 'Owner-agent payout booking snapshot was not found.';
  end if;

  if booking_row.owner_agent_deal_id is null
    or booking_row.owner_agent_deal_agent_id is distinct from p_beneficiary_user_id
    or booking_row.closing_agent_id is distinct from p_beneficiary_user_id
    or booking_row.owner_agent_deal_commission_ngn is distinct from p_amount
    or booking_row.closing_agent_commission_ngn is distinct from 0 then
    raise exception 'Owner-agent payout beneficiary or amount does not match the booking-time deal snapshot.';
  end if;

  if booking_row.owner_agent_deal_commission_type = 'percentage' then
    if booking_row.owner_agent_deal_commission_rate_bps is null
      or booking_row.owner_agent_deal_fixed_amount_ngn is not null then
      raise exception 'Owner-agent percentage snapshot has inconsistent terms.';
    end if;
    expected_amount := least(
      greatest(booking_row.accommodation_subtotal, 0),
      public.multiply_ngn_bps(
        booking_row.accommodation_subtotal,
        booking_row.owner_agent_deal_commission_rate_bps
      )
    );
  elsif booking_row.owner_agent_deal_commission_type = 'fixed' then
    if booking_row.owner_agent_deal_fixed_amount_ngn is null
      or booking_row.owner_agent_deal_commission_rate_bps is not null then
      raise exception 'Owner-agent fixed snapshot has inconsistent terms.';
    end if;
    expected_amount := least(
      greatest(booking_row.accommodation_subtotal, 0),
      booking_row.owner_agent_deal_fixed_amount_ngn
    );
  else
    raise exception 'Owner-agent payout snapshot has an unsupported commission type.';
  end if;

  if expected_amount <= 0
    or expected_amount is distinct from p_amount
    or booking_row.owner_agent_deal_commission_ngn is distinct from expected_amount then
    raise exception 'Owner-agent payout amount does not match the accepted booking-time commission terms.';
  end if;

  select * into offer_row
  from public.owner_agent_deal_offers o
  where o.id = booking_row.owner_agent_deal_id
  for key share;

  if not found
    or offer_row.property_id is distinct from booking_row.property_id
    or offer_row.status is distinct from 'accepted'
    or offer_row.accepted_by is distinct from booking_row.owner_agent_deal_agent_id
    or offer_row.accepted_by is distinct from p_beneficiary_user_id
    or offer_row.accepted_at is distinct from booking_row.owner_agent_deal_accepted_at
    or offer_row.commission_type is distinct from booking_row.owner_agent_deal_commission_type
    or offer_row.commission_rate_bps is distinct from booking_row.owner_agent_deal_commission_rate_bps
    or offer_row.fixed_amount_ngn is distinct from booking_row.owner_agent_deal_fixed_amount_ngn then
    raise exception 'Owner-agent commission beneficiary does not match the accepted offer and immutable booking-time agreement snapshot.';
  end if;
end;
$function$;

revoke all on function public.is_payout_extension_type(text) from public, anon, authenticated, service_role;
revoke all on function public.assert_payout_extension_attribution(text, uuid, integer) from public, anon, authenticated, service_role;

comment on function public.is_payout_extension_type(text) is
  'Private owner-agent payout extension capability; true only for owner_agent_deal_commission after the guarded schema checks pass.';

comment on function public.assert_payout_extension_attribution(text, uuid, integer) is
  'Private owner-agent payout validation against the accepted offer, immutable booking snapshot, agent beneficiary, and exact commission terms.';

do $owner_agent_postconditions$
declare
  type_hook oid := pg_catalog.to_regprocedure('public.is_payout_extension_type(text)');
  attribution_hook oid := pg_catalog.to_regprocedure('public.assert_payout_extension_attribution(text,uuid,integer)');
  payout_function oid := pg_catalog.to_regprocedure('public.update_payout_status(uuid,text,text)');
  adjustment_function oid := pg_catalog.to_regprocedure('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)');
  hook_owner text;
  hook_config text[];
  hook_is_secdef boolean;
  type_hook_definition text;
  attribution_hook_definition text;
  payout_definition text;
  adjustment_definition text;
begin
  if type_hook is null or attribution_hook is null or payout_function is null or adjustment_function is null then
    raise exception 'Postcondition failed: the payout extension hooks or protected core RPCs disappeared.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into hook_owner, hook_config, hook_is_secdef, type_hook_definition
  from pg_catalog.pg_proc p
  where p.oid = type_hook;

  if hook_owner <> 'postgres'
    or not hook_is_secdef
    or not coalesce(hook_config @> array['search_path=""'], false)
    or not public.is_payout_extension_type('owner_agent_deal_commission')
    or public.is_payout_extension_type('provider_charge')
    or has_function_privilege('anon', type_hook, 'EXECUTE')
    or has_function_privilege('authenticated', type_hook, 'EXECUTE') then
    raise exception 'Postcondition failed: owner-agent type capability is broader than expected or not private.';
  end if;

  select pg_catalog.pg_get_userbyid(p.proowner), p.proconfig, p.prosecdef,
         pg_catalog.pg_get_functiondef(p.oid)
    into hook_owner, hook_config, hook_is_secdef, attribution_hook_definition
  from pg_catalog.pg_proc p
  where p.oid = attribution_hook;

  if hook_owner <> 'postgres'
    or not hook_is_secdef
    or not coalesce(hook_config @> array['search_path=""'], false)
    or position('owner_agent_deal_offers' in lower(attribution_hook_definition)) = 0
    or position('owner_agent_deal_accepted_at' in lower(attribution_hook_definition)) = 0
    or position('multiply_ngn_bps' in lower(attribution_hook_definition)) = 0
    or has_function_privilege('anon', attribution_hook, 'EXECUTE')
    or has_function_privilege('authenticated', attribution_hook, 'EXECUTE') then
    raise exception 'Postcondition failed: owner-agent attribution handler does not validate the accepted offer/snapshot privately.';
  end if;

  select pg_catalog.pg_get_functiondef(p.oid)
    into payout_definition
  from pg_catalog.pg_proc p
  where p.oid = payout_function;

  select pg_catalog.pg_get_functiondef(p.oid)
    into adjustment_definition
  from pg_catalog.pg_proc p
  where p.oid = adjustment_function;

  if position('public.is_payout_extension_type' in payout_definition) = 0
    or position('public.assert_payout_extension_attribution' in payout_definition) = 0
    or position('A paid payout is terminal and cannot change to another payout status.' in payout_definition) = 0
    or position('owner_agent_deal_commission' in lower(adjustment_definition)) > 0
    or has_function_privilege('authenticated', payout_function, 'EXECUTE') is false
    or has_function_privilege('service_role', payout_function, 'EXECUTE') is false
    or has_function_privilege('anon', payout_function, 'EXECUTE') then
    raise exception 'Postcondition failed: extension changed core payout authorization/terminality or made owner-agent manual adjustments possible.';
  end if;
end;
$owner_agent_postconditions$;

commit;
