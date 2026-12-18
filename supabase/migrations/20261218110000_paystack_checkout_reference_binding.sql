-- Paystack checkout-reference binding (additive).
--
-- The paystack-initialize function binds each Paystack transaction reference to its booking, and
-- paystack-webhook refuses to confirm a booking unless the charge carries a reference bound to it.
-- Both functions fail closed (503) when these objects are missing, so THIS MIGRATION MUST BE
-- APPLIED BEFORE those two edge functions are deployed. See
-- docs/production-readiness/PHASE_3B_RELEASE_RUNBOOK.md for the release order.
--
-- Additive only: a new service-role-only table and two service-role-only functions. Nothing in
-- the existing booking flow calls them, so applying this alone changes no current behaviour.
-- The optional table-boundary trigger lives in
-- supabase/operations/proposals/paystack_checkout_reference_binding.sql (a separate, later step).
begin;

CREATE TABLE IF NOT EXISTS public.paystack_checkout_references (
  provider_reference text PRIMARY KEY
    CHECK (char_length(provider_reference) BETWEEN 1 AND 255),
  booking_id text NOT NULL REFERENCES public.bookings(id),
  bound_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS paystack_checkout_references_booking_idx
  ON public.paystack_checkout_references (booking_id, bound_at DESC);

ALTER TABLE public.paystack_checkout_references ENABLE ROW LEVEL SECURITY;
-- Service-role-only by design (same convention as provider_listings): the bind and verify
-- functions below are the only access path; clients never read or write this table.
REVOKE ALL ON TABLE public.paystack_checkout_references
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.paystack_checkout_references TO service_role;

CREATE OR REPLACE FUNCTION public.bind_paystack_checkout_reference(
  target_booking_id text,
  provider_ref text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  clean_ref text := btrim(coalesce(provider_ref, ''));
  booking_row public.bookings%rowtype;
  bound_booking_id text;
BEGIN
  IF clean_ref = '' OR char_length(clean_ref) > 255 THEN
    RAISE EXCEPTION 'A valid Paystack transaction reference is required.';
  END IF;

  SELECT * INTO booking_row
  FROM public.bookings
  WHERE id = target_booking_id OR reference = target_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found for checkout reference binding.';
  END IF;

  IF booking_row.status <> 'awaiting_payment' THEN
    RAISE EXCEPTION 'Booking is not awaiting payment.';
  END IF;

  IF booking_row.payment_deadline IS NOT NULL AND booking_row.payment_deadline <= now() THEN
    RAISE EXCEPTION 'Booking payment deadline has expired.';
  END IF;

  IF booking_row.payment_provider IS NOT NULL
     AND upper(btrim(booking_row.payment_provider)) <> 'PAYSTACK' THEN
    RAISE EXCEPTION 'Booking is already associated with a different payment provider.';
  END IF;

  -- Legacy payment references must not be silently replaced until operations has reconciled them.
  IF booking_row.payment_reference IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.paystack_checkout_references existing
       WHERE existing.booking_id = booking_row.id
         AND existing.provider_reference = btrim(booking_row.payment_reference)
     ) THEN
    RAISE EXCEPTION 'Existing booking payment reference requires reconciliation.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.booking_payment_records ledger
    WHERE ledger.provider_reference = clean_ref
      AND ledger.booking_id <> booking_row.id
  ) THEN
    RAISE EXCEPTION 'Paystack reference is already associated with another booking.';
  END IF;

  -- The primary key serializes concurrent attempts to claim a provider reference.
  -- A replay for the same booking is idempotent; a reference claimed by another booking fails.
  INSERT INTO public.paystack_checkout_references (provider_reference, booking_id)
  VALUES (clean_ref, booking_row.id)
  ON CONFLICT (provider_reference) DO NOTHING;

  SELECT booking_id INTO bound_booking_id
  FROM public.paystack_checkout_references
  WHERE provider_reference = clean_ref
  FOR UPDATE;

  IF bound_booking_id IS DISTINCT FROM booking_row.id THEN
    RAISE EXCEPTION 'Paystack reference is already bound to another booking.';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'booking_id', booking_row.id,
    'provider_reference', clean_ref
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.verify_paystack_checkout_reference(
  target_booking_id text,
  provider_ref text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.paystack_checkout_references binding
    JOIN public.bookings booking ON booking.id = binding.booking_id
    WHERE (booking.id = target_booking_id OR booking.reference = target_booking_id)
      AND binding.provider_reference = btrim(coalesce(provider_ref, ''))
  );
$function$;

REVOKE ALL ON FUNCTION public.bind_paystack_checkout_reference(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_paystack_checkout_reference(text, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.verify_paystack_checkout_reference(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_paystack_checkout_reference(text, text)
  TO service_role;


commit;
