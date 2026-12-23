-- READ-ONLY ledger export for scripts/resilience/payment-reconcile.mjs.
-- Run in the Supabase SQL editor, copy the JSON value of the single "ledger" cell into a file
-- (or download the result as JSON; the tool accepts both). One SELECT, no personal data.
select coalesce(
  json_agg(
    json_build_object(
      'booking_id', r.booking_id,
      'booking_reference', b.reference,
      'record_type', r.record_type,
      'status', r.status,
      'amount_naira', r.amount,
      'provider_reference', r.provider_reference,
      -- Name the payment provider only where a webhook or the booking itself shows it.
      'provider', case
        when r.operator_name ~ '^System \(.+ webhook\)$'
          then substring(r.operator_name from '^System \((.+) webhook\)$')
        when r.provider_reference = b.payment_reference then b.payment_provider
      end,
      'created_at', r.created_at,
      'exported_at', now()
    )
    order by r.created_at, r.id
  ),
  '[]'::json
) as ledger
from public.booking_payment_records r
join public.bookings b on b.id = r.booking_id
where r.record_type in (
  'guest_charge', 'unapplied_payment', 'accommodation_revenue',
  'provider_charge', 'refund', 'caution_refund'
);
