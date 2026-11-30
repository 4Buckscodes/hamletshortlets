-- Hybrid commercial booking snapshot and payout integration.
-- Existing pricing stays unchanged for bookings without an accepted owner-agent deal.
-- This migration is additive and must be applied through the normal migration pipeline.

alter table public.bookings
  add column if not exists owner_agent_deal_id uuid references public.owner_agent_deal_offers(id) on delete set null,
  add column if not exists owner_agent_deal_agent_id uuid references public.profiles(id) on delete set null,
  add column if not exists owner_agent_deal_commission_type text,
  add column if not exists owner_agent_deal_commission_rate_bps integer,
  add column if not exists owner_agent_deal_fixed_amount_ngn integer,
  add column if not exists owner_agent_deal_commission_ngn integer not null default 0,
  add column if not exists owner_agent_deal_accepted_at timestamptz;

alter table public.bookings
  drop constraint if exists bookings_owner_agent_deal_terms_check;
alter table public.bookings
  add constraint bookings_owner_agent_deal_terms_check check (
    (owner_agent_deal_id is null
      and owner_agent_deal_agent_id is null
      and owner_agent_deal_commission_type is null
      and owner_agent_deal_commission_rate_bps is null
      and owner_agent_deal_fixed_amount_ngn is null
      and owner_agent_deal_commission_ngn = 0
      and owner_agent_deal_accepted_at is null)
    or
    (owner_agent_deal_id is not null
      and owner_agent_deal_agent_id is not null
      and owner_agent_deal_commission_type is not null
      and owner_agent_deal_commission_type in ('percentage', 'fixed')
      and owner_agent_deal_commission_ngn >= 0
      and owner_agent_deal_accepted_at is not null
      and (
        (owner_agent_deal_commission_type = 'percentage'
          and owner_agent_deal_commission_rate_bps is not null
          and owner_agent_deal_commission_rate_bps between 1 and 10000
          and owner_agent_deal_fixed_amount_ngn is null)
        or
        (owner_agent_deal_commission_type = 'fixed'
          and owner_agent_deal_fixed_amount_ngn is not null
          and owner_agent_deal_fixed_amount_ngn > 0
          and owner_agent_deal_commission_rate_bps is null)
      ))
  );

-- Snapshot the latest accepted offer for the validated closing agent. The trigger
-- name sorts after enforce_booking_request_integrity, so the agent ID is validated first.
create or replace function public.apply_owner_agent_deal_to_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  deal_row public.owner_agent_deal_offers%rowtype;
  deal_amount integer := 0;
  released_standard_commission integer := 0;
begin
  if new.closing_agent_id is null then
    return new;
  end if;

  select * into deal_row
  from public.owner_agent_deal_offers o
  where o.property_id = new.property_id
    and o.status = 'accepted'
    and o.accepted_by = new.closing_agent_id
  order by o.accepted_at desc, o.created_at desc
  limit 1;

  if not found then
    return new;
  end if;

  if deal_row.commission_type = 'percentage' then
    deal_amount := least(
      greatest(new.accommodation_subtotal, 0),
      public.multiply_ngn_bps(new.accommodation_subtotal, deal_row.commission_rate_bps)
    );
  else
    deal_amount := least(
      greatest(new.accommodation_subtotal, 0),
      deal_row.fixed_amount_ngn
    );
  end if;

  released_standard_commission := greatest(coalesce(new.closing_agent_commission_ngn, 0), 0);

  new.owner_agent_deal_id := deal_row.id;
  new.owner_agent_deal_agent_id := deal_row.accepted_by;
  new.owner_agent_deal_commission_type := deal_row.commission_type;
  new.owner_agent_deal_commission_rate_bps := deal_row.commission_rate_bps;
  new.owner_agent_deal_fixed_amount_ngn := deal_row.fixed_amount_ngn;
  new.owner_agent_deal_commission_ngn := deal_amount;
  new.owner_agent_deal_accepted_at := deal_row.accepted_at;

  -- The owner-defined deal replaces, rather than stacks on top of, the
  -- standard closing-agent allocation from the guest service-fee pool.
  new.closing_agent_commission_ngn := 0;
  new.hamlet_allocation_ngn := greatest(
    0,
    coalesce(new.hamlet_allocation_ngn, 0) + released_standard_commission
  );

  return new;
end;
$function$;

drop trigger if exists z9_apply_owner_agent_deal_to_booking on public.bookings;
create trigger z9_apply_owner_agent_deal_to_booking
  before insert on public.bookings
  for each row execute function public.apply_owner_agent_deal_to_booking();


-- Booking-time deal terms are immutable. Changes require a new booking/offer,
-- never a silent rewrite of an existing commercial agreement.
create or replace function public.prevent_owner_agent_deal_snapshot_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if row(
    new.owner_agent_deal_id,
    new.owner_agent_deal_agent_id,
    new.owner_agent_deal_commission_type,
    new.owner_agent_deal_commission_rate_bps,
    new.owner_agent_deal_fixed_amount_ngn,
    new.owner_agent_deal_commission_ngn,
    new.owner_agent_deal_accepted_at
  ) is distinct from row(
    old.owner_agent_deal_id,
    old.owner_agent_deal_agent_id,
    old.owner_agent_deal_commission_type,
    old.owner_agent_deal_commission_rate_bps,
    old.owner_agent_deal_fixed_amount_ngn,
    old.owner_agent_deal_commission_ngn,
    old.owner_agent_deal_accepted_at
  ) then
    raise exception 'Accepted owner-agent deal terms are immutable after booking creation.';
  end if;
  return new;
end;
$function$;

drop trigger if exists booking_owner_agent_deal_snapshot_immutable on public.bookings;
create trigger booking_owner_agent_deal_snapshot_immutable
  before update on public.bookings
  for each row execute function public.prevent_owner_agent_deal_snapshot_mutation();

revoke all on function public.prevent_owner_agent_deal_snapshot_mutation() from public, anon;

-- Extend the existing ledger's allowed entry types.
alter table public.booking_payment_records
  drop constraint if exists booking_payment_records_type_check;
alter table public.booking_payment_records
  add constraint booking_payment_records_type_check check (
    record_type = any (array[
      'guest_charge','guest_service_fee','accommodation_revenue','mandatory_charges',
      'provider_charge','partner_commission','closing_agent_commission','referral_reward',
      'hamlet_allocation','payment_reserve','international_buffer','deposit_hold',
      'caution_refund','caution_deduction','commission_reversal','referral_reversal',
      'refund','owner_agent_deal_commission'
    ]::text[])
  );

create unique index if not exists booking_payment_records_owner_agent_deal_once_idx
  on public.booking_payment_records(booking_id, record_type)
  where record_type = 'owner_agent_deal_commission';

-- Reduce the owner accommodation ledger line by the agreed owner-funded deal share.
create or replace function public.net_owner_accommodation_ledger_for_agent_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  booking_row public.bookings%rowtype;
begin
  if new.record_type <> 'accommodation_revenue' then
    return new;
  end if;

  select * into booking_row
  from public.bookings
  where id = new.booking_id;

  if found and booking_row.owner_agent_deal_id is not null then
    new.amount := greatest(
      0,
      new.amount - booking_row.owner_agent_deal_commission_ngn
    );
    new.description := coalesce(new.description, 'Owner accommodation revenue')
      || ' · net of accepted owner-agent deal';
  end if;

  return new;
end;
$function$;

drop trigger if exists booking_payment_net_owner_agent_deal on public.booking_payment_records;
create trigger booking_payment_net_owner_agent_deal
  before insert on public.booking_payment_records
  for each row execute function public.net_owner_accommodation_ledger_for_agent_deal();

-- Record the matching partner payable exactly once after the owner accommodation
-- ledger line has been created by the verified payment webhook.
create or replace function public.record_owner_agent_deal_payout()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  booking_row public.bookings%rowtype;
begin
  if new.record_type <> 'accommodation_revenue' then
    return new;
  end if;

  select * into booking_row
  from public.bookings
  where id = new.booking_id;

  if not found
    or booking_row.owner_agent_deal_id is null
    or booking_row.owner_agent_deal_agent_id is null
    or booking_row.owner_agent_deal_commission_ngn <= 0 then
    return new;
  end if;

  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    description, variance, note, operator_name,
    beneficiary_user_id, payout_status
  )
  values (
    booking_row.id,
    'owner_agent_deal_commission',
    booking_row.owner_agent_deal_commission_ngn,
    coalesce(new.provider_reference, booking_row.reference) || ':owner_agent_deal',
    'recorded',
    'Accepted owner-agent deal commission (' || booking_row.owner_agent_deal_commission_type
      || ' · booking snapshot ' || booking_row.owner_agent_deal_id::text || ')',
    0,
    'Owner-funded commission. Payable after stay completion and subject to HAMLET payout approval.',
    'HAMLET payment webhook',
    booking_row.owner_agent_deal_agent_id,
    'pending'
  )
  on conflict (booking_id, record_type)
    where record_type = 'owner_agent_deal_commission'
  do nothing;

  return new;
end;
$function$;

drop trigger if exists booking_payment_record_owner_agent_deal_payout on public.booking_payment_records;
create trigger booking_payment_record_owner_agent_deal_payout
  after insert on public.booking_payment_records
  for each row execute function public.record_owner_agent_deal_payout();

-- Reverse the owner-agent payable on cancellations, no-shows and refunds.
-- Completion leaves the entry pending for the existing admin payout approval flow.
create or replace function public.reverse_owner_agent_deal_payout_on_booking_exit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status in ('cancelled', 'no_show', 'refunded')
    and old.status is distinct from new.status then
    update public.booking_payment_records
      set payout_status = 'reversed',
          status = 'reconciled',
          note = coalesce(note, '')
            || case when coalesce(note, '') = '' then '' else ' · ' end
            || 'Automatically reversed after booking status changed to '
            || new.status || '.',
          updated_at = now()
      where booking_id = new.id
        and record_type = 'owner_agent_deal_commission'
        and payout_status in ('pending', 'approved');
  end if;
  return new;
end;
$function$;

drop trigger if exists booking_reverse_owner_agent_deal_payout on public.bookings;
create trigger booking_reverse_owner_agent_deal_payout
  after update of status on public.bookings
  for each row execute function public.reverse_owner_agent_deal_payout_on_booking_exit();

-- Keep the admin manual ledger adjustment RPC aligned with the new entry type.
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
  if actor_id is null or not public.has_role('admin') then
    raise exception 'Only administrators can record manual ledger entries.';
  end if;

  if entry_type not in (
    'guest_charge', 'guest_service_fee', 'accommodation_revenue',
    'mandatory_charges', 'provider_charge', 'partner_commission',
    'closing_agent_commission', 'referral_reward', 'hamlet_allocation',
    'payment_reserve', 'international_buffer', 'deposit_hold',
    'caution_refund', 'caution_deduction', 'commission_reversal',
    'referral_reversal', 'refund', 'owner_agent_deal_commission'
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
    booking_row.id, entry_type, entry_amount, clean_ref, entry_status,
    actor_id, clean_desc, coalesce(entry_variance, 0), clean_note,
    coalesce(nullif(admin_name, ''), 'HAMLET administrator')
  )
  returning id into created_id;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'admin', 'ledger_adjustment_recorded', booking_row.reference,
    'Recorded ' || entry_type || ' (' || entry_amount || ' NGN, '
      || entry_status || '): ' || clean_desc
  );

  return created_id;
end;
$function$;

revoke all on function public.apply_owner_agent_deal_to_booking() from public, anon;
revoke all on function public.net_owner_accommodation_ledger_for_agent_deal() from public, anon;
revoke all on function public.record_owner_agent_deal_payout() from public, anon;
revoke all on function public.reverse_owner_agent_deal_payout_on_booking_exit() from public, anon;
revoke all on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) from public, anon;
grant execute on function public.record_ledger_adjustment(text, text, integer, text, text, text, integer, text) to authenticated;

comment on column public.bookings.owner_agent_deal_commission_ngn is
  'Immutable booking-time snapshot of owner-funded agent commission; does not alter historical bookings.';
