-- ROLLBACK for 20261221120000_stay_file_host_sections.sql.
--
-- NOT a migration. Deploy the app version without the Stay File host sections FIRST (it calls
-- get_guest_booking_stay_file and tolerates it missing), then run this in a transaction.
--
-- Refuses to run if any host has signed off a Stay File or any curated place exists: those rows
-- are host-authored content and should be exported, not dropped.

begin;

do $guard$
begin
  if to_regclass('public.property_stay_file') is not null
     and exists (select 1 from public.property_stay_file) then
    raise exception 'Rollback refused: property_stay_file holds host sign-offs. Export them first.';
  end if;
  if to_regclass('public.area_guide_places') is not null
     and exists (select 1 from public.area_guide_places) then
    raise exception 'Rollback refused: area_guide_places holds curated places. Export them first.';
  end if;
end;
$guard$;

drop function if exists public.get_guest_booking_stay_file(text);
drop function if exists public.admin_save_area_place(uuid, text, text, text, text, text, integer, boolean);
drop function if exists public.save_property_stay_file(text, jsonb, text[], boolean);
drop table if exists public.area_guide_places;
drop table if exists public.property_stay_file;

commit;
