-- Enforce Paystack checkout-reference binding at the bookings table boundary.
-- This protects against direct RPC or future application paths bypassing webhook checks.
begin;

create or replace function public.enforce_paystack_reference_before_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'confirmed'
     and old.status is distinct from 'confirmed'
     and upper(btrim(coalesce(new.payment_provider, ''))) = 'PAYSTACK' then
    if nullif(btrim(coalesce(new.payment_reference, '')), '') is null then
      raise exception 'Paystack booking confirmation requires a bound checkout reference.';
    end if;

    if upper(btrim(coalesce(old.payment_provider, ''))) <> 'PAYSTACK'
       or old.payment_reference is null
       or old.payment_reference is distinct from new.payment_reference then
      raise exception 'Paystack booking confirmation must use the checkout reference bound before payment.';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists enforce_paystack_reference_before_confirmation on public.bookings;
create trigger enforce_paystack_reference_before_confirmation
before update of status, payment_provider, payment_reference
on public.bookings
for each row
execute function public.enforce_paystack_reference_before_confirmation();

revoke all on function public.enforce_paystack_reference_before_confirmation() from public, anon, authenticated;

commit;
