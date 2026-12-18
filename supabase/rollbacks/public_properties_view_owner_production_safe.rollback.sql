-- ROLLBACK for supabase/operations/proposals/public_properties_view_owner_production_safe.sql.
-- NOT a migration. Restores the production view as captured read-only on 2026-12-18:
-- owned by postgres, security_barrier, Wayfinder fields read through to_jsonb(p.*) so they are
-- NULL when the columns do not exist. Existing SELECT grants on the view are preserved.
begin;

grant hamlet_public_view_owner to postgres;

create or replace view public.public_properties
with (security_barrier = true)
as
select
  p.id, p.title, p.property_type, p.area, p.public_address,
  (p.nightly_rate::bigint + floor((p.nightly_rate::bigint * 2000 + 5000)::numeric / 10000::numeric)::bigint)::integer as guest_nightly_ngn,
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
        case when jsonb_typeof(p.mandatory_charges) = 'array' then p.mandatory_charges else '[]'::jsonb end
      ) with ordinality as charge(value, ordinality)
      where jsonb_typeof(charge.value) = 'object'
    ),
    '[]'::jsonb
  ) as mandatory_charges,
  p.refundable_deposit, p.bedrooms, p.bathrooms, p.capacity, p.bed_setup,
  p.amenities, p.image_urls, p.house_rules, p.status,
  jsonb_build_object(
    'ownership', p.verification ->> 'ownership',
    'identity', p.verification ->> 'identity',
    'authority', p.verification ->> 'authority',
    'inspection', p.verification ->> 'inspection'
  ) as verification,
  p.trust_label, p.first_available_date, p.availability_confirmation_status,
  nullif(to_jsonb(p.*) ->> 'city', '') as city,
  nullif(to_jsonb(p.*) ->> 'public_location_summary', '') as public_location_summary,
  case when jsonb_typeof(to_jsonb(p.*) -> 'public_landmarks') = 'array'
    then array(select jsonb_array_elements_text(to_jsonb(p.*) -> 'public_landmarks'))
    else null::text[] end as public_landmarks,
  nullif(to_jsonb(p.*) ->> 'location_accuracy', '') as location_accuracy,
  nullif(to_jsonb(p.*) ->> 'wayfinder_status', '') as wayfinder_status,
  p.created_at, p.updated_at, p.tour_video_provider, p.tour_video_id, p.slug
from public.properties p
where p.status = 'approved';

-- Return ownership to postgres (the view owner role needs CREATE on the schema to give it up cleanly).
alter view public.public_properties owner to postgres;
revoke hamlet_public_view_owner from postgres;

-- The view reads the base table as postgres again, so the owner role's row policy is unused.
drop policy if exists "HAMLET public view owner reads approved properties" on public.properties;

commit;
