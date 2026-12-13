-- Audit D-01: reverse_booking_commissions_and_referrals is an internal helper (it takes the actor id as an
-- argument and reverses commission rows for any booking id), but the migration that created it never
-- revoked the default EXECUTE grant. A database built from these migrations therefore lets anon and
-- authenticated callers invoke it directly. Production already has it restricted to service_role
-- (applied out of band), so this migration only brings the repository in line.
-- Callers (record_booking_refund and the booking transitions) are SECURITY DEFINER and keep working.
revoke all on function public.reverse_booking_commissions_and_referrals(text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.reverse_booking_commissions_and_referrals(text, text, uuid, text) to service_role;
