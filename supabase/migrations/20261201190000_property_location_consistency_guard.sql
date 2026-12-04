-- Prevent a clearly contradictory Lagos neighbourhood/address pair from being submitted or approved.
-- This is deliberately conservative: unrecognised street/estate descriptions are not blocked;
-- they remain subject to HAMLET's normal human verification.

create or replace function public.hamlet_location_area_conflict(
  selected_area text,
  public_address text
)
returns text
language sql
immutable
set search_path = ''
as $$
  with aliases(area_name, alias) as (
    values
      ('Victoria Island', 'victoria island'),
      ('Ikoyi', 'ikoyi'),
      ('Ikoyi', 'old ikoyi'),
      ('Lekki Phase 1', 'lekki phase 1'),
      ('Lekki Phase 1', 'lekki phase one'),
      ('Ikate', 'ikate'),
      ('Ikate', 'ikate elegushi'),
      ('Ikate', 'kusenla'),
      ('Oniru', 'oniru'),
      ('Banana Island', 'banana island'),
      ('Ajah', 'ajah'),
      ('Ajah', 'sangotedo'),
      ('Ajah', 'chevron'),
      ('Yaba', 'yaba'),
      ('Yaba', 'sabo'),
      ('Yaba', 'akoka'),
      ('Yaba', 'alagomeji'),
      ('Shomolu', 'shomolu'),
      ('Shomolu', 'somolu'),
      ('Shomolu', 'onipanu'),
      ('Shomolu', 'palmgrove'),
      ('Shomolu', 'palm grove'),
      ('Shomolu', 'pedro'),
      ('Shomolu', 'bariga'),
      ('Surulere', 'surulere'),
      ('Surulere', 'bode thomas'),
      ('Surulere', 'adeniran ogunsanya'),
      ('Surulere', 'eric moore'),
      ('Surulere', 'ojuelegba'),
      ('Gbagada', 'gbagada'),
      ('Gbagada', 'ifako'),
      ('Gbagada', 'medina'),
      ('Maryland', 'maryland'),
      ('Maryland', 'mende'),
      ('Ikeja GRA', 'ikeja gra'),
      ('Ikeja', 'ikeja'),
      ('Ikeja', 'opebi'),
      ('Ikeja', 'allen'),
      ('Ikeja', 'adeniyi jones'),
      ('Ilupeju', 'ilupeju'),
      ('Ebute Metta', 'ebute metta'),
      ('Ogudu', 'ogudu'),
      ('Magodo', 'magodo')
  ),
  normalized as (
    select
      lower(trim(regexp_replace(coalesce(selected_area, ''), '[^a-zA-Z0-9]+', ' ', 'g'))) as selected_norm,
      ' ' || lower(trim(regexp_replace(coalesce(public_address, ''), '[^a-zA-Z0-9]+', ' ', 'g'))) || ' ' as address_norm
  ),
  selected as (
    select distinct a.area_name
    from aliases a, normalized n
    where ' ' || lower(a.area_name) || ' ' = ' ' || n.selected_norm || ' '
  ),
  found as (
    select distinct a.area_name
    from aliases a, normalized n
    where n.address_norm like '% ' || lower(a.alias) || ' %'
  ),
  conflicts as (
    select f.area_name
    from found f
    where exists (select 1 from selected)
      and not exists (
        select 1
        from selected s
        where s.area_name = f.area_name
          or (
            s.area_name in ('Lekki Phase 1', 'Ikate', 'Oniru')
            and f.area_name in ('Lekki Phase 1', 'Ikate', 'Oniru')
          )
          or (s.area_name = 'Ikeja' and f.area_name = 'Ikeja GRA')
      )
  )
  select string_agg(area_name, ', ' order by area_name)
  from conflicts;
$$;

revoke all on function public.hamlet_location_area_conflict(text, text) from public, anon;
grant execute on function public.hamlet_location_area_conflict(text, text) to authenticated, service_role;

create or replace function public.guard_property_location_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  conflicting_areas text;
begin
  if new.status in ('submitted', 'approved')
    and (
      tg_op = 'INSERT'
      or new.area is distinct from old.area
      or new.public_address is distinct from old.public_address
      or new.status is distinct from old.status
    )
  then
    conflicting_areas := public.hamlet_location_area_conflict(new.area, new.public_address);
    if conflicting_areas is not null then
      raise exception
        'Location mismatch: selected neighbourhood is %, but the public address identifies %. Correct the area or address before submitting.',
        new.area,
        conflicting_areas
        using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists properties_location_consistency_guard on public.properties;
create trigger properties_location_consistency_guard
before insert or update of area, public_address, status
on public.properties
for each row
execute function public.guard_property_location_consistency();
