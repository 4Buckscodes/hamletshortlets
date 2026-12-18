-- HAMLET production security hardening: constrain the approved-listing view owner.
--
-- The public_properties view is intentionally callable by anon/authenticated users.
-- It must not execute as the postgres superuser, because that bypasses the underlying
-- properties RLS policy. A dedicated NOLOGIN/NOBYPASSRLS owner gets only the columns
-- required by the view and can see only approved rows through its own RLS policy.
--
-- This also removes the broad PUBLIC EXECUTE grant from the five intentionally public
-- SECURITY DEFINER RPCs, replacing it with explicit anon/authenticated/service_role grants.
-- No booking, payment, partner, or property data is modified.

begin;

-- Keep this role isolated: it cannot log in, bypass RLS, or inherit privileges.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'hamlet_public_view_owner') then
    create role hamlet_public_view_owner nologin noinherit nobypassrls;
  else
    alter role hamlet_public_view_owner nologin noinherit nobypassrls;
  end if;
end
$$;

grant usage on schema public to hamlet_public_view_owner;
grant create on schema public to hamlet_public_view_owner;

-- The view needs the base nightly rate to calculate its guest-facing price, but that
-- column is not exposed by the view. The role is non-login and cannot bypass RLS.
grant select (
  id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
  mandatory_charges, refundable_deposit, bedrooms, bathrooms, capacity, bed_setup,
  amenities, image_urls, house_rules, status, verification, trust_label,
  first_available_date, availability_confirmation_status, created_at, updated_at,
  tour_video_provider, tour_video_id, slug
) on public.properties to hamlet_public_view_owner;

drop policy if exists "HAMLET public view owner reads approved properties" on public.properties;
create policy "HAMLET public view owner reads approved properties"
  on public.properties
  for select
  to hamlet_public_view_owner
  using (status = 'approved');

-- Rebuild the view with explicit source columns. In particular, do not use to_jsonb(p.*):
-- that would require broad row access and could silently start serialising newly added
-- private columns.
-- The optional Wayfinder location columns exist in some environments and not in others (production
-- does not have them). Project them when present and as typed NULLs otherwise, so the public view
-- keeps one 31-column contract everywhere and the owner role only ever needs explicit column grants.
do $view$
declare
  loc_cols text[] := array['city', 'public_location_summary', 'public_landmarks', 'location_accuracy', 'wayfinder_status'];
  loc_types text[] := array['text', 'text', 'text[]', 'text', 'text'];
  exprs text[] := '{}';
  col text;
  i integer;
begin
  for i in 1 .. array_length(loc_cols, 1) loop
    col := loc_cols[i];
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'properties' and column_name = col
    ) then
      execute format('grant select (%I) on public.properties to hamlet_public_view_owner', col);
      exprs := exprs || format('p.%I', col);
    else
      exprs := exprs || format('NULL::%s as %I', loc_types[i], col);
    end if;
  end loop;

  execute format($sql$
create or replace view public.public_properties
with (security_barrier = true)
as
select
  p.id,
  p.title,
  p.property_type,
  p.area,
  p.public_address,
  (
    p.nightly_rate::bigint
    + floor((p.nightly_rate::bigint * 2000 + 5000)::numeric / 10000::numeric)::bigint
  )::integer as guest_nightly_ngn,
  p.cleaning_fee,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'label', coalesce(nullif(btrim(charge.value ->> 'label'), ''), 'Mandatory charge'),
          'amount', greatest(0, coalesce(nullif(charge.value ->> 'amount', '')::integer, 0))
        )
        order by charge.ordinality
      )
      from jsonb_array_elements(
        case
          when jsonb_typeof(p.mandatory_charges) = 'array' then p.mandatory_charges
          else '[]'::jsonb
        end
      ) with ordinality as charge(value, ordinality)
      where jsonb_typeof(charge.value) = 'object'
    ),
    '[]'::jsonb
  ) as mandatory_charges,
  p.refundable_deposit,
  p.bedrooms,
  p.bathrooms,
  p.capacity,
  p.bed_setup,
  p.amenities,
  p.image_urls,
  p.house_rules,
  p.status,
  jsonb_build_object(
    'ownership', p.verification ->> 'ownership',
    'identity', p.verification ->> 'identity',
    'authority', p.verification ->> 'authority',
    'inspection', p.verification ->> 'inspection'
  ) as verification,
  p.trust_label,
  p.first_available_date,
  p.availability_confirmation_status,
  %s,
  %s,
  %s,
  %s,
  %s,
  p.created_at,
  p.updated_at,
  p.tour_video_provider,
  p.tour_video_id,
  p.slug
from public.properties p
where p.status = 'approved';
$sql$, exprs[1], exprs[2], exprs[3], exprs[4], exprs[5]);
end
$view$;

-- Supabase's migration role is not necessarily a superuser. Grant it temporary
-- membership so PostgreSQL permits the ownership transfer, then remove that membership.
grant hamlet_public_view_owner to postgres;
alter view public.public_properties owner to hamlet_public_view_owner;
revoke hamlet_public_view_owner from postgres;
revoke create on schema public from hamlet_public_view_owner;

-- The earlier broad approved-row policy must not be reintroduced.
drop policy if exists "Anyone can read approved property listings" on public.properties;

-- Public RPCs are intentionally exposed, but only to the API roles that need them.
revoke execute on function public.get_public_property_calendar(text[]) from public;
grant execute on function public.get_public_property_calendar(text[]) to anon, authenticated, service_role;

revoke execute on function public.get_unavailable_property_ids(date, date) from public;
grant execute on function public.get_unavailable_property_ids(date, date) to anon, authenticated, service_role;

revoke execute on function public.record_share_link_visit(text, text, text) from public;
grant execute on function public.record_share_link_visit(text, text, text) to anon, authenticated, service_role;

revoke execute on function public.resolve_referral_code(text) from public;
grant execute on function public.resolve_referral_code(text) to anon, authenticated, service_role;

revoke execute on function public.submit_property_enquiry(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_property_enquiry(text, text, text, text, text, text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;
