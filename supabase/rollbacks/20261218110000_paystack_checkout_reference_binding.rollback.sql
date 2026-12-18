-- ROLLBACK for 20261218110000_paystack_checkout_reference_binding.sql.
--
-- NOT a migration. Roll back the Paystack edge functions to the previous version FIRST (they call
-- these objects and fail closed without them), then run this in a transaction.
--
-- Refuses to run if any reference has been bound: those rows are payment evidence that links a
-- provider reference to a booking, and must be exported and reconciled, not dropped.

begin;

do $guard$
begin
  if to_regclass('public.paystack_checkout_references') is not null
     and exists (select 1 from public.paystack_checkout_references) then
    raise exception 'Rollback refused: paystack_checkout_references holds bound payment references. Export and reconcile them first.';
  end if;
end;
$guard$;

-- If the optional trigger proposal was applied, remove it first.
drop trigger if exists enforce_paystack_checkout_reference_binding on public.bookings;
drop function if exists public.enforce_paystack_checkout_reference_binding();
drop function if exists public.verify_paystack_checkout_reference(text, text);
drop function if exists public.bind_paystack_checkout_reference(text, text);
drop table if exists public.paystack_checkout_references;

commit;
