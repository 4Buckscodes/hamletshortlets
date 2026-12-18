-- Rollback for 20261212180000_record_unapplied_provider_payments.sql.
-- Refuses to run while any 'unapplied_payment' rows exist: those are financial records of money
-- received from a provider and must be resolved (refunded / reallocated) and exported by
-- operations, never silently deleted.
--
-- Deploy order matters: first redeploy the previous paystack-webhook Edge Function (without the
-- recordUnappliedPaymentRpc call), then run this. Otherwise the old-to-new handler would call a
-- function that no longer exists and fall back to the retry-only 422 behaviour (safe, but noisy).
begin;

do $$
declare
  def text;
begin
  if exists (select 1 from public.booking_payment_records where record_type = 'unapplied_payment') then
    raise exception 'Cannot roll back: unapplied_payment ledger rows exist. Resolve and export them first.';
  end if;

  drop function if exists public.record_unapplied_provider_payment(text, text, text, integer, text, text);

  select pg_get_constraintdef(oid) into def
    from pg_constraint
    where conrelid = 'public.booking_payment_records'::regclass
      and conname = 'booking_payment_records_type_check';

  if def is not null and position('unapplied_payment' in def) > 0 then
    alter table public.booking_payment_records drop constraint booking_payment_records_type_check;
    execute 'alter table public.booking_payment_records add constraint booking_payment_records_type_check '
      || replace(def, '''unapplied_payment''::text, ', '');
  end if;
end
$$;

notify pgrst, 'reload schema';
commit;
