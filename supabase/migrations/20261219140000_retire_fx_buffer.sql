-- Retire the FX buffer.
--
-- HAMLET no longer adds any exchange-rate markup. USD/GBP/EUR amounts are display-only equivalents
-- (domestic NGN total / reference rate, no uplift). The only amount charged through Paystack is the
-- domestic NGN total (bookings.guest_total), which equals bookings.settlement_total_ngn.
--
-- Historical bookings are NOT rewritten: the legacy international_buffer_* snapshot columns and the
-- 'international_buffer' ledger entry type stay readable so past records remain auditable, but no
-- code path writes a non-zero value to them any more. The only rows touched below are bookings that
-- are still unpaid (requested / checking / awaiting_payment), which must now be payable at the
-- un-buffered NGN amount. Production inspection before this migration: 0 such rows carry a buffer.
begin;

-- 1. Active quote function: stop adding the buffer, quote = converted domestic total.
CREATE OR REPLACE FUNCTION public.enforce_booking_request_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  listing public.properties%rowtype;
  stay_nights integer;
  charges jsonb;
  charges_total integer;
  owner_base_ngn integer;
  markup_ngn integer;
  domestic_accom_ngn integer;
  domestic_total_ngn integer;
  valid_closing_agent uuid := null;
  eligible_referrer uuid := null;
  closing_comm_ngn integer := 0;
  referrer_reward_ngn integer := 0;
  reserve_ngn integer := 0;
  hamlet_alloc_ngn integer := 0;
  requested_curr text := upper(btrim(coalesce(new.quote_currency, 'NGN')));
  fx_row public.currency_exchange_rates%rowtype;
  conv_base numeric(14, 2);
  ref_row public.partner_referrals%rowtype;
begin
  if (select auth.uid()) is null
    or new.guest_id <> (select auth.uid())
    or not public.has_role('guest') then
    raise exception 'A booking must belong to the signed-in guest.';
  end if;

  if not public.is_account_active() then
    raise exception 'Your account is currently suspended. Contact HAMLET operations.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.property_id, 0));

  select * into listing
    from public.properties
    where id = new.property_id and status = 'approved';

  if not found then
    raise exception 'This stay is not available for booking requests.';
  end if;

  if new.guest_count > listing.capacity then
    raise exception 'Guest count exceeds this property capacity.';
  end if;

  stay_nights := new.check_out - new.check_in;
  if stay_nights < 1 or stay_nights > 60 then
    raise exception 'Stay dates must be between 1 and 60 nights.';
  end if;

  if new.check_in < current_date then
    raise exception 'Check-in cannot be in the past.';
  end if;

  if listing.first_available_date is not null and new.check_in < listing.first_available_date then
    raise exception 'This property is first available from %.', listing.first_available_date;
  end if;

  if exists (
    select 1 from public.bookings existing
    where existing.property_id = new.property_id
      and existing.check_in < new.check_out
      and existing.check_out > new.check_in
      and (
        existing.status = 'confirmed'
        or (
          existing.status = 'awaiting_payment'
          and (existing.payment_deadline is null or existing.payment_deadline > now())
        )
      )
  ) then
    raise exception 'Those dates conflict with an existing booking.';
  end if;

  if exists (
    select 1 from public.property_availability_blocks blk
    where blk.property_id = new.property_id
      and blk.start_date < new.check_out
      and blk.end_date > new.check_in
  ) then
    raise exception 'Those dates are marked unavailable on the property calendar.';
  end if;

  -- Independent attribution resolution (never inferred from property introducer/manager)
  new.property_introducer_id := listing.property_introducer_id;
  new.authorised_manager_id := listing.authorised_manager_id;

  if new.closing_agent_id is not null and new.closing_agent_id <> new.guest_id then
    if exists (
      select 1 from public.profiles p
      where p.id = new.closing_agent_id
        and (
          p.role in ('partner', 'admin')
          or exists (
            select 1 from public.partner_network_memberships m
            where m.user_id = p.id and m.status = 'active'
          )
        )
        and p.account_status = 'active'
    ) then
      valid_closing_agent := new.closing_agent_id;
    end if;
  elsif new.guest_referral_source is not null and new.guest_referral_source like 'HML-%' then
    select p.id into valid_closing_agent
      from public.profiles p
      where p.referral_code = upper(btrim(new.guest_referral_source))
        and (
          p.role in ('partner', 'admin')
          or exists (
            select 1 from public.partner_network_memberships m
            where m.user_id = p.id and m.status = 'active'
          )
        )
        and p.account_status = 'active'
        and p.id <> new.guest_id
      limit 1;
  end if;

  new.closing_agent_id := valid_closing_agent;

  -- Check if closing agent has an active qualifying direct referrer within 90-day window
  if valid_closing_agent is not null then
    select * into ref_row
      from public.partner_referrals pr
      join public.profiles referrer_prof on referrer_prof.id = pr.referrer_partner_id
      where pr.referred_partner_id = valid_closing_agent
        and pr.referrer_partner_id <> valid_closing_agent
        and referrer_prof.account_status = 'active'
        and pr.status in ('registered', 'verified', 'active')
      limit 1;

    if found then
      new.direct_referrer_id := ref_row.referrer_partner_id;
      if ref_row.status = 'active'
        and ref_row.eligibility_ends_at is not null
        and ref_row.eligibility_ends_at > now() then
        eligible_referrer := ref_row.referrer_partner_id;
      end if;
    else
      new.direct_referrer_id := null;
    end if;
  else
    new.direct_referrer_id := null;
  end if;

  -- Single-source 20% domestic markup & internal allocation (§5.1 & §5.2)
  charges := coalesce(listing.mandatory_charges, '[]'::jsonb);
  charges_total := coalesce((
    select sum(greatest(0, round((charge ->> 'amount')::numeric)::integer))
    from jsonb_array_elements(charges) as item(charge)
  ), 0);

  owner_base_ngn := stay_nights * listing.nightly_rate;
  markup_ngn := public.multiply_ngn_bps(owner_base_ngn, 2000); -- 20.00%
  domestic_accom_ngn := owner_base_ngn + markup_ngn;
  domestic_total_ngn := domestic_accom_ngn + charges_total;

  reserve_ngn := public.multiply_ngn_bps(owner_base_ngn, 250); -- 2.50%
  if valid_closing_agent is not null then
    closing_comm_ngn := public.multiply_ngn_bps(owner_base_ngn, 1000); -- 10.00%
  end if;
  if eligible_referrer is not null then
    referrer_reward_ngn := public.multiply_ngn_bps(owner_base_ngn, 250); -- 2.50%
  end if;
  hamlet_alloc_ngn := greatest(0, markup_ngn - closing_comm_ngn - referrer_reward_ngn - reserve_ngn);

  new.pricing_rules_version := 'v3_20pct_guest_fee_no_fx_markup';
  new.owner_listed_price_ngn := owner_base_ngn;
  new.accommodation_subtotal := owner_base_ngn;
  new.domestic_markup_rate := 0.2000;
  new.domestic_markup_ngn := markup_ngn;
  new.hamlet_guest_fee := markup_ngn;
  new.domestic_guest_price_ngn := domestic_accom_ngn;
  new.mandatory_charges := charges;
  new.mandatory_total := charges_total;
  new.guest_total := domestic_total_ngn;
  new.refundable_deposit := listing.refundable_deposit;

  new.closing_agent_commission_ngn := closing_comm_ngn;
  new.direct_referrer_reward_ngn := referrer_reward_ngn;
  new.hamlet_allocation_ngn := hamlet_alloc_ngn;
  new.payment_reserve_ngn := reserve_ngn;
  new.actual_payment_fee_ngn := 0;

  -- Legacy historical columns: never accept client-supplied values.
  new.international_buffer_rate := 0;
  new.international_buffer_amount := 0;
  new.international_buffer_ngn_equiv := 0;

  -- Display-only USD/GBP/EUR equivalent of the domestic NGN total. No FX markup; payment stays in NGN.
  if requested_curr in ('USD', 'GBP', 'EUR') then
    select * into fx_row
      from public.currency_exchange_rates
      where currency = requested_curr;

    if not found or not fx_row.is_active or fx_row.ngn_per_unit <= 0 then
      raise exception 'Exchange rate for % is currently unavailable. Please complete your booking in NGN.', requested_curr;
    end if;

    if fx_row.expires_at is not null and fx_row.expires_at <= now() then
      raise exception 'Exchange rate for % has expired. Please complete your booking in NGN or refresh rates.', requested_curr;
    end if;

    conv_base := round((domestic_total_ngn::numeric / fx_row.ngn_per_unit), 2);

    new.quote_currency := requested_curr;
    new.currency_pair := fx_row.currency_pair;
    new.exchange_rate_ngn_per_unit := fx_row.ngn_per_unit;
    new.exchange_rate_source := fx_row.source;
    new.exchange_rate_timestamp := fx_row.effective_at;
    new.converted_base_amount := conv_base;
    new.quoted_guest_total := conv_base;
    new.settlement_total_ngn := domestic_total_ngn;
    new.quote_expires_at := now() + interval '30 minutes';
  else
    new.quote_currency := 'NGN';
    new.currency_pair := 'NGN/NGN';
    new.exchange_rate_ngn_per_unit := 1.0000;
    new.exchange_rate_source := 'domestic_ngn';
    new.exchange_rate_timestamp := now();
    new.converted_base_amount := domestic_total_ngn;
    new.quoted_guest_total := domestic_total_ngn;
    new.settlement_total_ngn := domestic_total_ngn;
    new.quote_expires_at := null;
  end if;

  new.status := 'requested';
  new.timeline := jsonb_build_array(jsonb_build_object(
    'at', now(),
    'label', 'Booking requested',
    'actor', 'Guest',
    'detail', case
      when new.quote_currency = 'NGN' then 'Awaiting availability and terms check'
      else 'Awaiting availability check · Quoted in ' || new.quote_currency || ' (display equivalent only · charged in NGN)'
    end
  ));

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_booking_fx_quote(target_booking_id text, target_currency text DEFAULT 'NGN'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_id uuid := (select auth.uid());
  booking_row public.bookings%rowtype;
  clean_curr text := upper(btrim(coalesce(target_currency, 'NGN')));
  fx_row public.currency_exchange_rates%rowtype;
  conv_base numeric(14, 2);
  new_expiry timestamptz := null;
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active guest account to refresh your booking quote.';
  end if;

  select * into booking_row
    from public.bookings
    where (id = target_booking_id or reference = target_booking_id)
      and guest_id = actor_id
    for update;

  if not found then
    raise exception 'Booking not found for your account.';
  end if;

  if booking_row.status not in ('requested', 'checking', 'awaiting_payment') then
    raise exception 'Quote currency cannot be changed once payment is confirmed or closed.';
  end if;

  if clean_curr not in ('NGN', 'USD', 'GBP', 'EUR') then
    raise exception 'Unsupported currency %.', clean_curr;
  end if;

  if clean_curr = 'NGN' then
    update public.bookings
      set quote_currency = 'NGN',
          currency_pair = 'NGN/NGN',
          exchange_rate_ngn_per_unit = 1.0000,
          exchange_rate_source = 'domestic_ngn',
          exchange_rate_timestamp = now(),
          converted_base_amount = guest_total,
          quoted_guest_total = guest_total,
          settlement_total_ngn = guest_total,
          quote_expires_at = null
      where id = booking_row.id;

    return jsonb_build_object(
      'quote_currency', 'NGN',
      'quoted_guest_total', booking_row.guest_total,
      'settlement_total_ngn', booking_row.guest_total
    );
  end if;

  select * into fx_row
    from public.currency_exchange_rates
    where currency = clean_curr;

  if not found or not fx_row.is_active or fx_row.ngn_per_unit <= 0
    or (fx_row.expires_at is not null and fx_row.expires_at <= now()) then
    raise exception 'Exchange rate for % is unavailable or expired. Continue in NGN.', clean_curr;
  end if;

  conv_base := round((booking_row.guest_total::numeric / fx_row.ngn_per_unit), 2);
  new_expiry := now() + interval '30 minutes';

  update public.bookings
    set quote_currency = clean_curr,
        currency_pair = fx_row.currency_pair,
        exchange_rate_ngn_per_unit = fx_row.ngn_per_unit,
        exchange_rate_source = fx_row.source,
        exchange_rate_timestamp = fx_row.effective_at,
        converted_base_amount = conv_base,
        quoted_guest_total = conv_base,
        settlement_total_ngn = booking_row.guest_total,
        quote_expires_at = new_expiry
    where id = booking_row.id;

  return jsonb_build_object(
    'quote_currency', clean_curr,
    'converted_base_amount', conv_base,
    'quoted_guest_total', conv_base,
    'settlement_total_ngn', booking_row.guest_total,
    'quote_expires_at', new_expiry
  );
end;
$function$;

-- 2. Payment confirmation: expect exactly the domestic NGN total; no buffer ledger line.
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
  expected_ngn := booking_row.guest_total;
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
    'Guest payment verified via webhook (' || stay_nights || ' nights + mandatory charges + 20% domestic accommodation markup)',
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

-- 3. Notification payload: drop the buffer keys.
CREATE OR REPLACE FUNCTION public.enqueue_booking_event_notifications(target_booking_id text, target_event_type text, decision_note text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  booking_row public.bookings%rowtype;
  property_row public.properties%rowtype;
  guest_name text := 'Guest';
  guest_email text;
  first_image_url text;
  stay_nights integer;
  clean_note text := nullif(btrim(coalesce(decision_note, '')), '');
  base_payload jsonb;
  partner_rec record;
  partner_count integer := 0;
  enqueued_count integer := 0;
  row_inserted integer := 0;
begin
  if target_event_type not in (
    'booking_payment_reminder',
    'booking_extension_requested',
    'booking_extension_approved',
    'booking_extension_declined',
    'booking_request_created',
    'booking_availability_confirmed',
    'booking_availability_declined',
    'booking_payment_confirmed',
    'booking_cancelled',
    'booking_expired',
    'booking_refunded'
  ) then
    raise exception 'Unsupported booking notification event type %.', target_event_type;
  end if;

  select * into booking_row
    from public.bookings
    where id = target_booking_id or reference = target_booking_id;

  if not found then
    return 0;
  end if;

  select * into property_row
    from public.properties
    where id = booking_row.property_id;

  select
    coalesce(nullif(btrim(p.full_name), ''), 'Guest'),
    nullif(btrim(coalesce(u.email, '')), '')
    into guest_name, guest_email
    from public.profiles p
    left join auth.users u on u.id = p.id
    where p.id = booking_row.guest_id;

  if property_row.image_urls is not null and coalesce(array_length(property_row.image_urls, 1), 0) > 0 then
    first_image_url := nullif(btrim(coalesce(property_row.image_urls[1], '')), '');
  end if;

  stay_nights := greatest(1, booking_row.check_out - booking_row.check_in);

  base_payload := jsonb_build_object(
    'booking_id', booking_row.id,
    'booking_reference', booking_row.reference,
    'property_id', booking_row.property_id,
    'property_title', coalesce(property_row.title, 'HAMLET Verified Stay'),
    'property_type', coalesce(property_row.property_type, 'Apartment'),
    'property_area', coalesce(property_row.area, 'Lagos'),
    'property_address', coalesce(property_row.public_address, 'Lagos, Nigeria'),
    'property_image_url', first_image_url,
    'guest_name', coalesce(guest_name, 'Guest'),
    'check_in', booking_row.check_in::text,
    'check_out', booking_row.check_out::text,
    'nights', stay_nights,
    'guest_count', booking_row.guest_count,
    'accommodation_subtotal', booking_row.accommodation_subtotal,
    'owner_listed_price_ngn', coalesce(booking_row.owner_listed_price_ngn, booking_row.accommodation_subtotal),
    'domestic_markup_ngn', coalesce(booking_row.domestic_markup_ngn, booking_row.hamlet_guest_fee),
    'mandatory_total', booking_row.mandatory_total,
    'hamlet_guest_fee', booking_row.hamlet_guest_fee,
    'guest_total', booking_row.guest_total,
    'refundable_deposit', booking_row.refundable_deposit,
    'quote_currency', coalesce(booking_row.quote_currency, 'NGN'),
    'currency_pair', coalesce(booking_row.currency_pair, 'NGN/NGN'),
    'exchange_rate_ngn_per_unit', coalesce(booking_row.exchange_rate_ngn_per_unit, 1),
    'quoted_guest_total', coalesce(booking_row.quoted_guest_total, booking_row.guest_total),
    'settlement_total_ngn', coalesce(booking_row.settlement_total_ngn, booking_row.guest_total),
    'status', booking_row.status,
    'payment_deadline', booking_row.payment_deadline,
    'special_requests', nullif(btrim(coalesce(booking_row.special_requests, '')), ''),
    'decision_note', clean_note,
    'cancel_reason', nullif(btrim(coalesce(booking_row.cancel_reason, '')), ''),
    'refund_amount', booking_row.refund_amount
  );

  -- 1. Guest notification (all booking lifecycle events notify the booking guest)
  insert into public.booking_notifications (
    booking_id,
    booking_reference,
    property_id,
    event_type,
    recipient_type,
    recipient_user_id,
    recipient_email,
    delivery_status,
    last_error,
    idempotency_key,
    payload
  )
  values (
    booking_row.id,
    booking_row.reference,
    booking_row.property_id,
    target_event_type,
    'guest',
    booking_row.guest_id,
    guest_email,
    case when guest_email is null then 'failed' else 'pending' end,
    case when guest_email is null then 'Guest account has no email address configured.' else null end,
    booking_row.id || ':' || target_event_type || ':guest',
    base_payload
  )
  on conflict (idempotency_key) do nothing;

  get diagnostics row_inserted = row_count;
  enqueued_count := enqueued_count + row_inserted;

  -- 2. Authorized property partner notification(s)
  if target_event_type in (
    'booking_extension_requested',
    'booking_request_created',
    'booking_payment_confirmed',
    'booking_cancelled',
    'booking_expired',
    'booking_refunded'
  ) then
    for partner_rec in
      select distinct on (lower(btrim(u.email)))
        pa.user_id,
        btrim(u.email) as email,
        coalesce(nullif(btrim(p.full_name), ''), 'Property Partner') as partner_name,
        coalesce(nullif(btrim(pa.access_role), ''), 'Partner') as access_role
      from public.property_access pa
      join public.profiles p on p.id = pa.user_id
      join auth.users u on u.id = pa.user_id
      where pa.property_id = booking_row.property_id
        and pa.status = 'active'
        and p.account_status = 'active'
        and p.role = 'partner'
        and nullif(btrim(coalesce(u.email, '')), '') is not null
      order by lower(btrim(u.email)), pa.granted_at asc
    loop
      partner_count := partner_count + 1;

      insert into public.booking_notifications (
        booking_id,
        booking_reference,
        property_id,
        event_type,
        recipient_type,
        recipient_user_id,
        recipient_email,
        delivery_status,
        idempotency_key,
        payload
      )
      values (
        booking_row.id,
        booking_row.reference,
        booking_row.property_id,
        target_event_type,
        'partner',
        partner_rec.user_id,
        partner_rec.email,
        'pending',
        booking_row.id || ':' || target_event_type || ':partner:' || partner_rec.user_id::text,
        base_payload || jsonb_build_object(
          'partner_name', partner_rec.partner_name,
          'partner_role', partner_rec.access_role
        )
      )
      on conflict (idempotency_key) do nothing;

      get diagnostics row_inserted = row_count;
      enqueued_count := enqueued_count + row_inserted;
    end loop;

    if partner_count = 0 and target_event_type = 'booking_request_created' then
      insert into public.booking_notifications (
        booking_id,
        booking_reference,
        property_id,
        event_type,
        recipient_type,
        recipient_email,
        delivery_status,
        last_error,
        idempotency_key,
        payload
      )
      values (
        booking_row.id,
        booking_row.reference,
        booking_row.property_id,
        target_event_type,
        'partner',
        null,
        'failed',
        'No active authorized property partner email found for property.',
        booking_row.id || ':' || target_event_type || ':partner:unassigned',
        base_payload
      )
      on conflict (idempotency_key) do nothing;

      get diagnostics row_inserted = row_count;
      enqueued_count := enqueued_count + row_inserted;
    end if;
  end if;

  -- 3. HAMLET internal operations notification
  if target_event_type in (
    'booking_payment_reminder',
    'booking_extension_requested',
    'booking_extension_approved',
    'booking_extension_declined'
  ) then
    return enqueued_count;
  end if;

  insert into public.booking_notifications (
    booking_id,
    booking_reference,
    property_id,
    event_type,
    recipient_type,
    recipient_email,
    delivery_status,
    idempotency_key,
    payload
  )
  values (
    booking_row.id,
    booking_row.reference,
    booking_row.property_id,
    target_event_type,
    'operations',
    null,
    'pending',
    booking_row.id || ':' || target_event_type || ':operations',
    base_payload
  )
  on conflict (idempotency_key) do nothing;

  get diagnostics row_inserted = row_count;
  enqueued_count := enqueued_count + row_inserted;

  return enqueued_count;
end;
$function$;

-- 4. Rate configuration functions no longer write a buffer rate.
CREATE OR REPLACE FUNCTION public.upsert_exchange_rate_config(target_currency text, next_ngn_per_unit numeric, rate_source text, next_is_active boolean DEFAULT true, next_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_id uuid := (select auth.uid());
  clean_curr text := upper(btrim(coalesce(target_currency, '')));
  clean_source text := btrim(coalesce(rate_source, ''));
  pair_label text;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can configure exchange rates.';
  end if;

  if clean_curr not in ('USD', 'GBP', 'EUR') then
    raise exception 'Unsupported international currency %.', clean_curr;
  end if;

  if next_ngn_per_unit is null or next_ngn_per_unit <= 0 then
    raise exception 'Exchange rate must be greater than zero.';
  end if;

  if length(clean_source) < 3 then
    raise exception 'Provide a rate source label (min 3 characters).';
  end if;

  pair_label := 'NGN/' || clean_curr;

  insert into public.currency_exchange_rates (
    currency, currency_pair, ngn_per_unit, source,
    effective_at, expires_at, is_active, updated_by, updated_at
  )
  values (
    clean_curr, pair_label, round(next_ngn_per_unit, 4), clean_source,
    now(), next_expires_at, coalesce(next_is_active, true), actor_id, now()
  )
  on conflict (currency) do update
    set ngn_per_unit = excluded.ngn_per_unit,
        source = excluded.source,
        effective_at = now(),
        expires_at = excluded.expires_at,
        is_active = excluded.is_active,
        updated_by = actor_id,
        updated_at = now();

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      'admin',
      'exchange_rate_updated',
      pair_label,
      pair_label || ' set to ' || round(next_ngn_per_unit, 4)::text
        || ' NGN (source: ' || clean_source
        || ', active: ' || coalesce(next_is_active, true)::text || ')'
    );
end;
$function$;
CREATE OR REPLACE FUNCTION public.apply_fx_rate_refresh(target_currency text, next_ngn_per_unit numeric, rate_source text, valid_hours integer DEFAULT 48)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  clean_curr text := upper(btrim(coalesce(target_currency, '')));
  previous public.currency_exchange_rates%rowtype;
begin
  if clean_curr not in ('USD', 'GBP', 'EUR') then
    raise exception 'Unsupported currency %.', clean_curr;
  end if;
  if next_ngn_per_unit is null or next_ngn_per_unit <= 0 then
    raise exception 'Exchange rate must be greater than zero.';
  end if;
  if valid_hours is null or valid_hours < 1 or valid_hours > 168 then
    raise exception 'Validity must be between 1 and 168 hours.';
  end if;

  select * into previous from public.currency_exchange_rates where currency = clean_curr;

  -- Safety: once a provider rate is stored, refuse a sudden jump of more than 25%.
  if found and previous.source = rate_source
     and abs(next_ngn_per_unit / previous.ngn_per_unit - 1) > 0.25 then
    raise exception 'Rate for % changed by more than 25%%; not applied. Review manually.', clean_curr;
  end if;

  insert into public.currency_exchange_rates (
    currency, currency_pair, ngn_per_unit, source,
    effective_at, expires_at, is_active, updated_at
  )
  values (
    clean_curr, 'NGN/' || clean_curr, round(next_ngn_per_unit, 4), rate_source,
    now(), now() + make_interval(hours => valid_hours), true, now()
  )
  on conflict (currency) do update
    set ngn_per_unit = excluded.ngn_per_unit,
        source = excluded.source,
        effective_at = now(),
        expires_at = excluded.expires_at,
        is_active = true,
        updated_at = now();
end;
$function$;

-- 5. Manual ledger adjustments can no longer create buffer entries (historical rows keep the type).
do $$
declare
  def text;
  patched text;
begin
  select pg_get_functiondef('public.record_ledger_adjustment(text,text,integer,text,text,text,integer,text)'::regprocedure) into def;
  patched := replace(def, '''payment_reserve'', ''international_buffer'', ''deposit_hold'',', '''payment_reserve'', ''deposit_hold'',');
  if patched = def then raise exception 'record_ledger_adjustment: pattern not found'; end if;
  execute patched;
end $$;

-- 6. Remove the buffer configuration from the rate table.
alter table public.currency_exchange_rates drop column if exists buffer_rate;

-- 7. Unpaid bookings become payable at the un-buffered NGN amount. Paid / confirmed / cancelled /
--    completed bookings are historical financial records and are deliberately left untouched.
update public.bookings
  set settlement_total_ngn = guest_total,
      quoted_guest_total = case when quote_currency = 'NGN' then guest_total else converted_base_amount end,
      international_buffer_rate = 0,
      international_buffer_amount = 0,
      international_buffer_ngn_equiv = 0
  where status in ('requested', 'checking', 'awaiting_payment')
    and (international_buffer_ngn_equiv > 0 or settlement_total_ngn <> guest_total);

-- 8. New rules version for new bookings; historical rows keep the version they were priced under.
alter table public.bookings
  alter column pricing_rules_version set default 'v3_20pct_guest_fee_no_fx_markup';

comment on column public.bookings.international_buffer_rate is 'HISTORICAL ONLY. Legacy FX buffer snapshot from bookings priced under v2_20pct_markup_10pct_fx_buffer. Always 0 for new bookings; never read for pricing.';
comment on column public.bookings.international_buffer_amount is 'HISTORICAL ONLY. Legacy FX buffer snapshot (quote currency). Always 0 for new bookings; never read for pricing.';
comment on column public.bookings.international_buffer_ngn_equiv is 'HISTORICAL ONLY. Legacy FX buffer snapshot (NGN). Always 0 for new bookings; never read for pricing.';
comment on column public.bookings.settlement_total_ngn is 'NGN amount charged through Paystack. Equals guest_total for every booking priced under v3_20pct_guest_fee_no_fx_markup.';
comment on column public.bookings.quoted_guest_total is 'Display-only equivalent of the NGN total in quote_currency at exchange_rate_ngn_per_unit. Carries no markup and is never the charged amount.';

commit;
