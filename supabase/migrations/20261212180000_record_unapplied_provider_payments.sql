-- HAMLET payments audit P-01: never lose track of money that was actually collected.
--
-- Problem: confirm_booking_payment_webhook raises when a verified provider payment can no
-- longer be applied (deadline passed, booking cancelled/expired, booking already paid with a
-- different reference, property no longer approved, dates now conflicting ...). The webhook
-- then answers 422, the provider retries a few times and gives up, and HAMLET's database has
-- no trace that the guest was charged.
--
-- Fix (additive, no business-rule change): a new service_role-only function records such a
-- payment as a flagged 'unapplied_payment' ledger row plus an admin audit entry. The
-- paystack-webhook Edge Function calls it ONLY when confirm_booking_payment_webhook fails with a
-- business-rule error (SQLSTATE P0001), then answers 200 so the provider stops retrying.
-- confirm_booking_payment_webhook itself is intentionally left untouched (older migrations
-- patch its source text, so renaming or wrapping it would break them).
--
--  * Transient errors (deadlock, timeout, connectivity) are not P0001, so the provider keeps
--    retrying them as before.
--  * Malformed input (no reference, non-NGN currency, negative amount) and unknown bookings are
--    NOT recorded; they raise, because there is nothing trustworthy to attach to.
--  * A reference already linked to a different booking is not recorded either, and a replay of
--    the reference that actually confirmed the booking is reported as already applied.
--  * Replays are idempotent: the unique (provider_reference, record_type, booking_id) index makes
--    repeat deliveries a no-op (one ledger row, one audit entry).
--
-- No money is moved, refunded or confirmed. Confirmed bookings, existing payment rows and payout
-- logic are untouched.
-- Rollback: supabase/rollbacks/20261212180000_record_unapplied_provider_payments.rollback.sql

begin;

-- 1. Allow the new ledger record type, preserving whatever types the target database already has.
do $$
declare
  def text;
begin
  select pg_get_constraintdef(oid) into def
    from pg_constraint
    where conrelid = 'public.booking_payment_records'::regclass
      and conname = 'booking_payment_records_type_check';

  if def is null then
    raise exception 'booking_payment_records_type_check not found';
  end if;

  if position('unapplied_payment' in def) = 0 then
    if position('ARRAY[' in def) = 0 then
      raise exception 'Unexpected shape for booking_payment_records_type_check: %', def;
    end if;
    alter table public.booking_payment_records drop constraint booking_payment_records_type_check;
    execute 'alter table public.booking_payment_records add constraint booking_payment_records_type_check '
      || replace(def, 'ARRAY[', 'ARRAY[''unapplied_payment''::text, ');
  end if;
end
$$;

-- 2. Service-only recorder for payments that cannot be applied.
create or replace function public.record_unapplied_provider_payment(
  target_booking_id text,
  provider_name text,
  provider_ref text,
  paid_amount_naira integer,
  currency_code text default 'NGN',
  failure_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  clean_provider text := btrim(coalesce(provider_name, ''));
  clean_ref text := btrim(coalesce(provider_ref, ''));
  clean_note text := left(nullif(btrim(coalesce(failure_note, '')), ''), 300);
  booking_row record;
  inserted_id uuid;
begin
  if clean_provider = '' or clean_ref = '' then
    raise exception 'Payment provider name and provider reference are required.';
  end if;

  if upper(btrim(coalesce(currency_code, ''))) <> 'NGN' then
    raise exception 'Unsupported payment currency. Only NGN settlement is accepted.';
  end if;

  if paid_amount_naira is null or paid_amount_naira < 0 then
    raise exception 'Paid amount must be a non-negative integer in Naira.';
  end if;

  select b.id, b.reference, b.guest_id, b.status, b.payment_reference
    into booking_row
    from public.bookings b
    where b.id = target_booking_id or b.reference = target_booking_id
    for update;

  if not found then
    raise exception 'Booking not found for payment recording.';
  end if;

  if exists (
    select 1
    from public.booking_payment_records r
    where r.provider_reference = clean_ref
      and r.booking_id <> booking_row.id
  ) then
    raise exception 'Provider reference is already linked to another booking.';
  end if;

  -- The reference that actually confirmed this booking is not "unapplied".
  if booking_row.status = 'confirmed' and booking_row.payment_reference = clean_ref then
    return jsonb_build_object(
      'status', 'already_confirmed',
      'booking_id', booking_row.id,
      'reference', booking_row.reference,
      'variance', 0
    );
  end if;

  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    description, variance, note, operator_name
  )
  values (
    booking_row.id,
    'unapplied_payment',
    paid_amount_naira,
    clean_ref,
    'flagged',
    'Payment received from provider but could not be applied to this booking — manual review and refund decision required',
    0,
    clean_note,
    'System (' || clean_provider || ' webhook)'
  )
  on conflict (provider_reference, record_type, booking_id)
    where provider_reference is not null
  do nothing
  returning id into inserted_id;

  if inserted_id is not null then
    insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
      values (
        booking_row.guest_id,
        'system',
        'payment_unapplied',
        booking_row.reference,
        clean_provider || ' ref ' || clean_ref || ': ' || paid_amount_naira
          || ' NGN received but not applied to a ' || booking_row.status || ' booking'
          || case when clean_note is null then '' else ' — ' || clean_note end
      );
  end if;

  return jsonb_build_object(
    'status', 'flagged_unapplied_payment',
    'booking_id', booking_row.id,
    'reference', booking_row.reference,
    'variance', 0
  );
end;
$function$;

revoke all on function public.record_unapplied_provider_payment(text, text, text, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.record_unapplied_provider_payment(text, text, text, integer, text, text)
  to service_role;

notify pgrst, 'reload schema';

commit;
