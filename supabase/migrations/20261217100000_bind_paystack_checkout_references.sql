-- Bind every Paystack checkout reference to exactly one awaiting booking.
-- This is additive: historical migrations remain immutable.
begin;

create unique index if not exists bookings_payment_reference_unique_idx
  on public.bookings (payment_reference)
  where payment_reference is not null;

create or replace function public.bind_paystack_checkout_reference(
  target_booking_id text,
  provider_ref text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  booking_row public.bookings%rowtype;
  clean_ref text := btrim(coalesce(provider_ref, ''));
begin
  if clean_ref = '' then
    raise exception 'Paystack transaction reference is required.';
  end if;

  select * into booking_row
  from public.bookings
  where id = target_booking_id or reference = target_booking_id
  for update;

  if not found then
    raise exception 'Booking not found for checkout reference binding.';
  end if;

  if booking_row.status <> 'awaiting_payment' then
    raise exception 'Booking is not awaiting payment.';
  end if;

  if booking_row.payment_deadline is not null and booking_row.payment_deadline <= now() then
    raise exception 'Booking payment deadline has expired.';
  end if;

  if booking_row.payment_reference is not null
     and booking_row.payment_reference <> clean_ref then
    raise exception 'A different Paystack reference is already bound to this booking.';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.id <> booking_row.id and b.payment_reference = clean_ref
  ) or exists (
    select 1 from public.booking_payment_records r
    where r.provider_reference = clean_ref and r.booking_id <> booking_row.id
  ) then
    raise exception 'Paystack reference is already associated with another booking.';
  end if;

  update public.bookings
  set payment_reference = clean_ref,
      payment_provider = 'Paystack'
  where id = booking_row.id
    and (payment_reference is null or payment_reference = clean_ref);

  return jsonb_build_object(
    'ok', true,
    'booking_id', booking_row.id,
    'reference', booking_row.reference,
    'provider_reference', clean_ref
  );
end;
$function$;

create or replace function public.verify_paystack_checkout_reference(
  target_booking_id text,
  provider_ref text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.bookings b
    where (b.id = target_booking_id or b.reference = target_booking_id)
      and b.payment_provider = 'Paystack'
      and b.payment_reference = btrim(coalesce(provider_ref, ''))
  );
$function$;

revoke all on function public.bind_paystack_checkout_reference(text, text)
  from public, anon, authenticated;
revoke all on function public.verify_paystack_checkout_reference(text, text)
  from public, anon, authenticated;
grant execute on function public.bind_paystack_checkout_reference(text, text) to service_role;
grant execute on function public.verify_paystack_checkout_reference(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
