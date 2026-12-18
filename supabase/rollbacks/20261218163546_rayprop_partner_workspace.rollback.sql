-- Refuses if any assignment exists, so partner access is never silently lost.
do $$ begin
  if exists (select 1 from public.provider_partner_assignments) then
    raise exception 'provider_partner_assignments has rows; remove them deliberately first';
  end if;
end $$;
drop trigger if exists trg_assign_new_rayprop_request_to_partner on public.external_booking_request_sources;
drop function if exists public.assign_new_rayprop_request_to_partner();
drop function if exists public.partner_respond_rayprop_booking_request(uuid, text, text);
drop function if exists public.partner_list_rayprop_booking_requests();
drop function if exists public.admin_list_rayprop_partner_accounts();
drop function if exists public.admin_assign_provider_partner(text, uuid, boolean);
drop index if exists public.external_booking_sources_assigned_partner_idx;
alter table public.external_booking_request_sources drop column if exists assigned_partner_id;
drop table if exists public.provider_partner_assignments;
