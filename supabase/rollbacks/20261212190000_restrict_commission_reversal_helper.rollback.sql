-- Restores the previous (unsafe) default grants. Only use if a caller outside the database is proven to need it.
grant execute on function public.reverse_booking_commissions_and_referrals(text, text, uuid, text) to public, anon, authenticated;
