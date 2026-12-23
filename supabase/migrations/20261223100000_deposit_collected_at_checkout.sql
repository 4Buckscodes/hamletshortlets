-- Collect the refundable caution deposit at checkout (owner decision, 2026-12-23).
--
-- The guest makes one Paystack payment: stay total (bookings.guest_total) + caution deposit
-- (bookings.refundable_deposit). See docs/HYBRID_COMMERCIAL_MODEL.md section 4.
-- guest_total keeps its meaning (the stay, without the deposit), so fees, commissions, owner proceeds
-- and foreign-currency display are unchanged. No existing row is rewritten.
--
-- RELEASE ORDER: website, then the paystack-initialize Edge Function, then this migration, back to back,
-- with no booking in awaiting_payment. In that order an in-between payment is confirmed (at worst
-- flagged as a variance), never held as underpaid.
-- ROLLBACK: supabase/rollbacks/20261223100000_deposit_collected_at_checkout.rollback.sql
begin;

-- 1. The verified webhook expects stay + deposit. Identical to 20261219140000 except expected_ngn and
--    the guest_charge description.
CREATE OR REPLACE FUNCTION public.confirm_booking_payment_webhook(target_booking_id text, provider_name text, provider_ref text, paid_amount_naira integer, provider_fee_naira integer DEFAULT 0, currency_code text DEFAULT 'NGN'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  clean_provider text := btrim(coalesce(provider_name, ''));
  clean_ref text := btrim(coalesce(provider_ref, ''));
  clean_currency text := upper(btrim(coalesce(currency_code, '')));
  booking_row public.bookings%rowtype;
  property_row public.properties%rowtype;
  stay_nights integer;
  expected_ngn integer;
  amount_variance integer;
  operator_label text;
  inserted_flag_id uuid;
  access_row record;
  commission_amount integer;
  shortfall_ngn integer;
begin
  if clean_provider = '' or clean_ref = '' then
    raise exception 'Payment provider name and provider reference are required.';
  end if;

  if clean_currency <> 'NGN' then
    raise exception 'Unsupported payment currency %. Only NGN settlement is accepted.', clean_currency;
  end if;

  if paid_amount_naira is null or paid_amount_naira < 0 then
    raise exception 'Paid amount must be a non-negative integer in Naira.';
  end if;

  if coalesce(provider_fee_naira, 0) < 0 then
    raise exception 'Provider fee must be non-negative.';
  end if;

  select * into booking_row
    from public.bookings
    where id = target_booking_id or reference = target_booking_id
    for update;

  if not found then
    raise exception 'Booking not found for payment confirmation.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(booking_row.property_id, 0));

  if exists (
    select 1
    from public.booking_payment_records existing_rec
    where existing_rec.provider_reference = clean_ref
      and existing_rec.booking_id <> booking_row.id
  ) then
    raise exception 'Provider reference % is already linked to another booking.', clean_ref;
  end if;

  if booking_row.status = 'confirmed' and booking_row.payment_reference = clean_ref then
    return jsonb_build_object(
      'status', 'already_confirmed',
      'booking_id', booking_row.id,
      'reference', booking_row.reference,
      'variance', 0
    );
  end if;

  if booking_row.status <> 'awaiting_payment' then
    raise exception 'Booking % cannot be confirmed from status %.', booking_row.reference, booking_row.status;
  end if;

  select * into property_row
    from public.properties
    where id = booking_row.property_id
    for update;

  if not found or property_row.status <> 'approved' then
    raise exception 'Property is no longer approved for booking confirmation.';
  end if;

  if booking_row.check_in < current_date then
    raise exception 'Booking check-in date has already passed.';
  end if;

  if booking_row.payment_deadline is not null and booking_row.payment_deadline + public.booking_payment_grace() <= now() then
    raise exception 'Booking payment deadline has already expired.';
  end if;

  if exists (
    select 1
    from public.bookings existing
    where existing.id <> booking_row.id
      and existing.property_id = booking_row.property_id
      and existing.status in ('confirmed', 'awaiting_payment')
      and (existing.status <> 'awaiting_payment' or existing.payment_deadline > now())
      and existing.check_in < booking_row.check_out
      and existing.check_out > booking_row.check_in
  ) then
    raise exception 'Booking dates now conflict with another active booking.';
  end if;

  if exists (
    select 1
    from public.property_availability_blocks blk
    where blk.property_id = booking_row.property_id
      and blk.start_date < booking_row.check_out
      and blk.end_date > booking_row.check_in
  ) then
    raise exception 'Booking dates now conflict with an unavailable calendar block.';
  end if;

  stay_nights := booking_row.check_out - booking_row.check_in;
  -- The refundable caution deposit is collected in the same payment as the stay.
  expected_ngn := booking_row.guest_total + greatest(0, coalesce(booking_row.refundable_deposit, 0));
  amount_variance := paid_amount_naira - expected_ngn;
  operator_label := 'System (' || clean_provider || ' webhook)';

  -- Underpayment: keep booking unconfirmed, flag ledger & audit for manual operations review
  if paid_amount_naira < expected_ngn then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, note, operator_name
    )
    values (
      booking_row.id,
      'guest_charge',
      paid_amount_naira,
      clean_ref,
      'flagged',
      'Underpaid webhook callback — booking held unconfirmed pending operations review',
      amount_variance,
      'Expected ' || expected_ngn || ' NGN; received ' || paid_amount_naira || ' NGN.',
      operator_label
    )
    on conflict (provider_reference, record_type, booking_id)
      where provider_reference is not null
    do nothing
    returning id into inserted_flag_id;

    if inserted_flag_id is not null then
      update public.bookings
        set timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', 'Payment amount mismatch flagged — manual review required',
          'actor', operator_label,
          'detail', 'Ref ' || clean_ref || ' · received ' || paid_amount_naira || ' NGN vs expected ' || expected_ngn || ' NGN'
        ))
        where id = booking_row.id;

      insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
        values (
          booking_row.guest_id,
          'system',
          'payment_amount_mismatch',
          booking_row.reference,
          'Webhook ref ' || clean_ref || ' underpaid: received ' || paid_amount_naira || ' NGN, expected ' || expected_ngn || ' NGN.'
        );
    end if;

    return jsonb_build_object(
      'status', 'flagged_underpayment',
      'booking_id', booking_row.id,
      'reference', booking_row.reference,
      'variance', amount_variance
    );
  end if;

  -- Confirm booking after server-side webhook & availability verification
  update public.bookings
    set status = 'confirmed',
        payment_provider = clean_provider,
        payment_reference = clean_ref,
        actual_payment_fee_ngn = coalesce(provider_fee_naira, 0),
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(
          jsonb_build_object(
            'at', now(),
            'label', 'Payment verified server-side via provider webhook',
            'actor', operator_label,
            'detail', 'Ref ' || clean_ref || ' · ' || paid_amount_naira || ' NGN'
          ),
          jsonb_build_object(
            'at', now(),
            'label', 'Booking confirmed — availability rechecked. No overlap.',
            'actor', 'HAMLET system',
            'detail', null
          )
        )
    where id = booking_row.id;

  -- 1. Guest payment collected
  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    description, variance, note, operator_name
  )
  values (
    booking_row.id,
    'guest_charge',
    paid_amount_naira,
    clean_ref,
    case when amount_variance = 0 then 'reconciled' else 'flagged' end,
    'Guest payment verified via webhook (' || stay_nights || ' nights + mandatory charges + 20% domestic accommodation markup'
      || case when booking_row.refundable_deposit > 0 then ' + refundable caution deposit)' else ')' end,
    amount_variance,
    case when amount_variance = 0 then null else 'Overpayment variance recorded for manual reconciliation.' end,
    operator_label
  );

  -- 2. Owner accommodation revenue (100% of listed price B, 0% HAMLET owner fee)
  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    description, variance, operator_name, payout_status
  )
  values (
    booking_row.id,
    'accommodation_revenue',
    booking_row.accommodation_subtotal,
    clean_ref,
    'recorded',
    'Owner accommodation revenue (' || stay_nights || ' nights · 0% HAMLET owner fee)',
    0,
    operator_label,
    'pending'
  );

  -- 3. Disclosed mandatory non-accommodation charges
  if booking_row.mandatory_total > 0 then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, operator_name, payout_status
    )
    values (
      booking_row.id,
      'mandatory_charges',
      booking_row.mandatory_total,
      clean_ref,
      'recorded',
      'Disclosed mandatory property charges (owner settlement)',
      0,
      operator_label,
      'pending'
    );
  end if;

  -- 4. HAMLET 20% domestic accommodation markup (headline fee line)
  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    description, variance, operator_name
  )
  values (
    booking_row.id,
    'guest_service_fee',
    booking_row.hamlet_guest_fee,
    clean_ref,
    'reconciled',
    'HAMLET domestic accommodation markup (20.0% of owner listed price)',
    0,
    operator_label
  );

  -- 4a. Internal allocation of the 20% markup (§5.2 & §5.3):
  if booking_row.closing_agent_id is not null and booking_row.closing_agent_commission_ngn > 0 then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, operator_name, beneficiary_user_id, payout_status
    )
    values (
      booking_row.id,
      'closing_agent_commission',
      booking_row.closing_agent_commission_ngn,
      clean_ref || ':closing_agent',
      'recorded',
      'Closing agent commission allocation (10.0% of owner listed price — payable after stay completion)',
      0,
      operator_label,
      booking_row.closing_agent_id,
      'pending'
    );
  end if;

  if booking_row.payment_reserve_ngn > 0 then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, note, operator_name
    )
    values (
      booking_row.id,
      'payment_reserve',
      booking_row.payment_reserve_ngn,
      clean_ref || ':payment_reserve',
      'reconciled',
      'Internal payment & settlement cost reserve (2.5% of owner listed price)',
      0,
      'Internal budget allocation only — actual gateway charges are recorded separately in provider_charge.',
      operator_label
    );
  end if;

  if booking_row.hamlet_allocation_ngn > 0 then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, operator_name
    )
    values (
      booking_row.id,
      'hamlet_allocation',
      booking_row.hamlet_allocation_ngn,
      clean_ref || ':hamlet_allocation',
      'reconciled',
      'HAMLET net markup allocation (after closing agent, eligible referrer & 2.5% payment reserve)',
      0,
      operator_label
    );
  end if;

  -- 5. Refundable caution deposit (excluded from the 20% guest service fee & commissions)
  if booking_row.refundable_deposit > 0 then
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, operator_name
    )
    values (
      booking_row.id,
      'deposit_hold',
      booking_row.refundable_deposit,
      clean_ref,
      'recorded',
      'Refundable caution deposit — tracked separately, excluded from markup & commissions',
      0,
      operator_label
    );

    insert into public.booking_caution_deposits (
      booking_id, property_id, guest_id, amount_ngn, status, collection_reference
    )
    values (
      booking_row.id, booking_row.property_id, booking_row.guest_id,
      booking_row.refundable_deposit, 'received', clean_ref
    )
    on conflict (booking_id) do update
      set status = case
            when public.booking_caution_deposits.status = 'due' then 'received'
            else public.booking_caution_deposits.status
          end,
          collection_reference = coalesce(public.booking_caution_deposits.collection_reference, clean_ref),
          updated_at = now();
  end if;

  -- 6. Actual provider processing charge (recorded separately from 2.5% internal reserve §5.3)
  if coalesce(provider_fee_naira, 0) > 0 then
    shortfall_ngn := greatest(0, provider_fee_naira - booking_row.payment_reserve_ngn);
    insert into public.booking_payment_records (
      booking_id, record_type, amount, provider_reference, status,
      description, variance, note, operator_name
    )
    values (
      booking_row.id,
      'provider_charge',
      provider_fee_naira,
      clean_ref,
      'recorded',
      'Actual payment gateway processing charge recorded for reconciliation',
      0,
      'Compared against ' || booking_row.payment_reserve_ngn || ' NGN internal reserve; '
        || case
             when shortfall_ngn > 0 then shortfall_ngn || ' NGN excess absorbed by HAMLET allocation (never deducted from owner or partner commissions).'
             else 'covered within 2.5% internal reserve (never deducted from owner or partner commissions).'
           end,
      operator_label
    );
  end if;

  -- 7. Explicitly agreed property co-host commissions (for non-closing-agent property mandates)
  for access_row in
    select user_id, commission_rate, commission_note
    from public.property_access
    where property_id = booking_row.property_id
      and status = 'active'
      and commission_rate is not null
      and commission_rate > 0
      and (booking_row.closing_agent_id is null or user_id <> booking_row.closing_agent_id)
  loop
    commission_amount := round(booking_row.accommodation_subtotal * access_row.commission_rate)::integer;
    if commission_amount > 0 then
      insert into public.booking_payment_records (
        booking_id, record_type, amount, provider_reference, status,
        description, variance, note, operator_name, beneficiary_user_id, payout_status
      )
      values (
        booking_row.id,
        'partner_commission',
        commission_amount,
        clean_ref || ':commission:' || access_row.user_id::text,
        'recorded',
        'Agreed partner commission (' || round(access_row.commission_rate * 100, 1) || '% of accommodation subtotal — manual settlement)',
        0,
        access_row.commission_note,
        operator_label,
        access_row.user_id,
        'pending'
      );
    end if;
  end loop;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      booking_row.guest_id,
      'system',
      'payment_verified',
      booking_row.reference,
      'Webhook verified (' || clean_provider || ' · ' || clean_ref || '). Paid: ' || paid_amount_naira || ' NGN; variance: ' || amount_variance || ' NGN.'
    );

  return jsonb_build_object(
    'status', 'confirmed',
    'booking_id', booking_row.id,
    'reference', booking_row.reference,
    'variance', amount_variance
  );
end;
$function$;

-- 2. The same money can never be returned twice. A booking refund and a deposit refund are recorded by
--    two different functions, so the shared limit lives here. AFTER INSERT: an idempotent replay
--    (on conflict do nothing) inserts no row and is not counted.
create or replace function public.guard_booking_money_returned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $guard$
declare
  booking_row public.bookings%rowtype;
  collected_ngn bigint;
  accounted_ngn bigint;
begin
  -- Serialises concurrent refunds on the same booking.
  select * into booking_row from public.bookings where id = new.booking_id for update;
  if not found then
    return null;
  end if;

  collected_ngn := booking_row.guest_total::bigint + greatest(0, coalesce(booking_row.refundable_deposit, 0));

  select coalesce(sum(r.amount), 0) into accounted_ngn
    from public.booking_payment_records r
    where r.booking_id = new.booking_id
      and r.record_type in ('refund', 'caution_refund', 'caution_deduction');

  if accounted_ngn > collected_ngn then
    raise exception 'Refunds and deposit decisions on this booking would total % NGN, more than the % NGN stay and deposit.',
      accounted_ngn, collected_ngn;
  end if;

  -- A booking refund that returns everything has also returned the whole deposit: close its record.
  if new.record_type = 'refund' and new.amount = collected_ngn then
    update public.booking_caution_deposits
      set status = 'refund_completed',
          refunded_amount_ngn = amount_ngn,
          deducted_amount_ngn = 0,
          refund_reference = coalesce(refund_reference, new.provider_reference),
          decision_by = coalesce(new.recorded_by, decision_by),
          decision_at = now(),
          updated_at = now()
      where booking_id = new.booking_id
        and status not in ('refund_completed', 'partially_refunded');
  end if;

  return null;
end;
$guard$;

revoke all on function public.guard_booking_money_returned() from public, anon, authenticated;

drop trigger if exists guard_booking_money_returned on public.booking_payment_records;
create trigger guard_booking_money_returned
  after insert on public.booking_payment_records
  for each row
  when (new.record_type in ('refund', 'caution_refund', 'caution_deduction'))
  execute function public.guard_booking_money_returned();

comment on column public.bookings.settlement_total_ngn is 'NGN stay total, equal to guest_total. The guest is charged this plus refundable_deposit in one Paystack payment.';

commit;
