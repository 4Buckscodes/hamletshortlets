-- PROPOSAL ONLY: table-boundary enforcement for Paystack checkout references (step 2 of 2).
--
-- Step 1 is the migration supabase/migrations/20261218110000_paystack_checkout_reference_binding.sql
-- (table, bind and verify functions), which the Paystack edge functions require.
--
-- This step adds a BEFORE UPDATE trigger on public.bookings so that even a direct service-role or
-- table write cannot mark a Paystack booking confirmed with an unbound or substituted reference.
-- It changes existing behaviour: any code path that confirms a Paystack booking without first
-- binding a reference will be refused. Apply it only after the edge functions have been deployed
-- and a real payment has been bound and confirmed end to end. Do not execute against production
-- without owner approval and a snapshot rehearsal.

BEGIN;

DO $precondition$
BEGIN
  IF to_regclass('public.paystack_checkout_references') IS NULL
     OR to_regprocedure('public.bind_paystack_checkout_reference(text,text)') IS NULL
     OR to_regprocedure('public.verify_paystack_checkout_reference(text,text)') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: apply migration 20261218110000_paystack_checkout_reference_binding first.';
  END IF;
END;
$precondition$;

CREATE OR REPLACE FUNCTION public.enforce_paystack_checkout_reference_binding()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.status = 'confirmed'
     AND upper(btrim(coalesce(OLD.payment_provider, ''))) = 'PAYSTACK'
     AND (
       NEW.payment_provider IS DISTINCT FROM OLD.payment_provider
       OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
     ) THEN
    RAISE EXCEPTION 'Confirmed Paystack payment reference is immutable.';
  END IF;

  IF NEW.status = 'confirmed'
     AND upper(btrim(coalesce(NEW.payment_provider, ''))) = 'PAYSTACK' THEN
    IF nullif(btrim(coalesce(NEW.payment_reference, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Paystack booking confirmation requires a bound checkout reference.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.paystack_checkout_references binding
      WHERE binding.booking_id = NEW.id
        AND binding.provider_reference = btrim(NEW.payment_reference)
    ) THEN
      RAISE EXCEPTION 'Paystack booking confirmation requires the previously bound checkout reference.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS enforce_paystack_checkout_reference_binding ON public.bookings;
CREATE TRIGGER enforce_paystack_checkout_reference_binding
BEFORE UPDATE OF status, payment_provider, payment_reference
ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.enforce_paystack_checkout_reference_binding();

REVOKE ALL ON FUNCTION public.enforce_paystack_checkout_reference_binding()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
