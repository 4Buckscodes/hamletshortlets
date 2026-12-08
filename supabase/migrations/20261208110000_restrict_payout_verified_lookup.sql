-- Only security-definer functions (hold_unverified_partner_payout, update_payout_status) call this helper.
-- Stop signed-in users from checking any other user's payout-verification status through /rest/v1/rpc.
revoke all on function public.is_partner_payout_verified(uuid) from public, anon, authenticated;
grant execute on function public.is_partner_payout_verified(uuid) to service_role;
