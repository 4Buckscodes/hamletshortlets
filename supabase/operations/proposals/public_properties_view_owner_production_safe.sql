-- PROPOSAL ONLY. Do NOT place in supabase/migrations and do NOT apply without the owner's approval,
-- a verified backup and a rehearsal. Do not use `supabase db push` (migration history has drifted).
--
-- Production-safe variant of 20261212150000_harden_public_properties_view_owner.sql.
--
-- Why a variant: the 20261212150000 migration selects p.city, p.public_location_summary,
-- p.public_landmarks, p.location_accuracy and p.wayfinder_status directly. Those five columns come
-- from the Wayfinder migration (20261024180000), which production does NOT have (checked read-only
-- on 2026-12-18), so that migration would error and roll back there. This variant:
--   * includes each of those five columns only if it exists on public.properties; otherwise it
--     exposes a typed NULL under the same name, so the view's shape and types do not change;
--   * grants the dedicated view owner SELECT only on columns that exist;
--   * keeps everything else from 20261212150000: a NOLOGIN, NOBYPASSRLS owner role that can read
--     approved rows only, an explicit column list (no to_jsonb(p.*)), security_barrier on, and the
--     existing anon/authenticated SELECT grant on the view.
-- It deliberately does NOT touch pg_net (the net schema is owned by supabase_admin, so REVOKEs from
-- the postgres role are silent no-ops) and does not change any RPC grants.
--
-- Fails loudly (and rolls back) if the base table lacks a required column or the live view's
-- column list differs from the expected 30 columns, rather than guessing.
-- Rollback: supabase/rollbacks/public_properties_view_owner_production_safe.rollback.sql

begin;

do $pre$
declare
  required text[] := array[
    'id','title','property_type','area','public_address','nightly_rate','cleaning_fee',
    'mandatory_charges','refundable_deposit','bedrooms','bathrooms','capacity','bed_setup',
    'amenities','image_urls','house_rules','status','verification','trust_label',
    'first_available_date','availability_confirmation_status','created_at','updated_at',
    'tour_video_provider','tour_video_id','slug'
  ];
  missing text;
begin
  if to_regclass('public.public_properties') is null then
    raise exception 'Precondition failed: public.public_properties is absent.';
  end if;

  select string_agg(c, ', ') into missing
  from unnest(required) c
  where not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = c
  );
  if missing is not null then
    raise exception 'Precondition failed: public.properties lacks required column(s): %', missing;
  end if;

  if (
    select array_agg(attname::text order by attnum)
    from pg_attribute
    where attrelid = 'public.public_properties'::regclass and attnum > 0 and not attisdropped
  ) is distinct from array[
    'id','title','property_type','area','public_address','guest_nightly_ngn','cleaning_fee',
    'mandatory_charges','refundable_deposit','bedrooms','bathrooms','capacity','bed_setup',
    'amenities','image_urls','house_rules','status','verification','trust_label',
    'first_available_date','availability_confirmation_status','city','public_location_summary',
    'public_landmarks','location_accuracy','wayfinder_status','created_at','updated_at',
    'tour_video_provider','tour_video_id','slug'
  ] then
    raise exception 'Precondition failed: live public_properties columns differ from the reviewed projection; reconcile before replacing it.';
  end if;
end
$pre$;

do $role$
begin
  if not exists (select 1 from pg_roles where rolname = 'hamlet_public_view_owner') then
    create role hamlet_public_view_owner nologin noinherit nobypassrls;
  else
    alter role hamlet_public_view_owner nologin noinherit nobypassrls;
  end if;
end
$role$;

grant usage on schema public to hamlet_public_view_owner;
grant create on schema public to hamlet_public_view_owner;

-- Column-level grant, restricted to columns that actually exist.
do $grant$
declare
  cols text;
begin
  select string_agg(quote_ident(c), ', ' order by c) into cols
  from unnest(array[
    'id','title','property_type','area','public_address','nightly_rate','cleaning_fee',
    'mandatory_charges','refundable_deposit','bedrooms','bathrooms','capacity','bed_setup',
    'amenities','image_urls','house_rules','status','verification','trust_label',
    'city','public_location_summary','public_landmarks','location_accuracy','wayfinder_status',
    'first_available_date','availability_confirmation_status','created_at','updated_at',
    'tour_video_provider','tour_video_id','slug'
  ]) c
  where exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = c
  );
  execute format('grant select (%s) on public.properties to hamlet_public_view_owner', cols);
end
$grant$;

drop policy if exists "HAMLET public view owner reads approved properties" on public.properties;
create policy "HAMLET public view owner reads approved properties"
  on public.properties
  for select
  to hamlet_public_view_owner
  using (status = 'approved');

-- Rebuild the view with an explicit projection. Optional Wayfinder columns are real when present
-- and typed NULLs when not, so create or replace sees identical names, order and types.
do $view$
declare
  has_city boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='properties' and column_name='city');
  has_summary boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='properties' and column_name='public_location_summary');
  has_landmarks boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='properties' and column_name='public_landmarks');
  has_accuracy boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='properties' and column_name='location_accuracy');
  has_wayfinder boolean := exists (select 1 from information_schema.columns where table_schema='public' and table_name='properties' and column_name='wayfinder_status');
  sql text;
begin
  sql := $v$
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
  %s as city,
  %s as public_location_summary,
  %s as public_landmarks,
  %s as location_accuracy,
  %s as wayfinder_status,
  p.created_at,
  p.updated_at,
  p.tour_video_provider,
  p.tour_video_id,
  p.slug
from public.properties p
where p.status = 'approved'
$v$;
  execute format(
    sql,
    case when has_city then 'p.city' else 'null::text' end,
    case when has_summary then 'p.public_location_summary' else 'null::text' end,
    case when has_landmarks then 'p.public_landmarks' else 'null::text[]' end,
    case when has_accuracy then 'p.location_accuracy' else 'null::text' end,
    case when has_wayfinder then 'p.wayfinder_status' else 'null::text' end
  );
end
$view$;

grant hamlet_public_view_owner to postgres;
alter view public.public_properties owner to hamlet_public_view_owner;
revoke hamlet_public_view_owner from postgres;
revoke create on schema public from hamlet_public_view_owner;

-- Reads of the base table by anonymous visitors must keep going through the view only.
drop policy if exists "Anyone can read approved property listings" on public.properties;

do $post$
begin
  if pg_get_userbyid((select relowner from pg_class where oid = 'public.public_properties'::regclass))
       <> 'hamlet_public_view_owner' then
    raise exception 'Postcondition failed: view owner was not transferred.';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'hamlet_public_view_owner'
                 and not rolcanlogin and not rolbypassrls and not rolsuper) then
    raise exception 'Postcondition failed: view owner role is not NOLOGIN/NOBYPASSRLS.';
  end if;
  if not coalesce((select reloptions @> array['security_barrier=true']
                   from pg_class where oid = 'public.public_properties'::regclass), false) then
    raise exception 'Postcondition failed: security_barrier is not set.';
  end if;
  if pg_get_viewdef('public.public_properties'::regclass, true) ~* 'to_jsonb' then
    raise exception 'Postcondition failed: view still serialises a whole row.';
  end if;
  if not has_table_privilege('anon', 'public.public_properties', 'select')
     or not has_table_privilege('authenticated', 'public.public_properties', 'select') then
    raise exception 'Postcondition failed: anon/authenticated lost SELECT on the view.';
  end if;
  if has_table_privilege('anon', 'public.properties', 'select') then
    raise exception 'Postcondition failed: anon can read the base properties table.';
  end if;
end
$post$;

notify pgrst, 'reload schema';

commit;
