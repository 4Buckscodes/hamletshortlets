-- Stay File: the host-authored honest essentials, the quirks, and a curated "Around you" list.
--
-- * property_stay_file: what the host says about power, water, internet, cooling, kitchen and
--   security, plus up to six plain quirks. Every save is a host sign-off (who and when), and
--   guests see the essentials only after a sign-off exists. Writes go through
--   save_property_stay_file; nothing here is inferred or generated.
-- * area_guide_places: HAMLET-curated places per area, not per listing. Written by admins only.
-- * get_guest_booking_stay_file: the one guest read path. The guest must own the booking and it
--   must be confirmed or completed. It also returns the listing's house rules, which guests cannot
--   read from the properties table.
-- Additive: no existing object is changed.

create table if not exists public.property_stay_file (
  property_id text primary key references public.properties (id) on delete cascade,
  essentials jsonb not null default '[]'::jsonb,
  quirks text[] not null default '{}',
  signed_off_by uuid references public.profiles (id),
  signed_off_at timestamptz,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(essentials) = 'array'),
  check (coalesce(array_length(quirks, 1), 0) <= 6)
);

create table if not exists public.area_guide_places (
  id uuid primary key default gen_random_uuid(),
  area text not null check (char_length(btrim(area)) between 1 and 120),
  category text not null
    check (category in ('eat', 'coffee', 'groceries', 'pharmacy', 'hospital', 'cash', 'transport')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 240),
  distance_label text not null default '' check (char_length(distance_label) <= 60),
  sort_order integer not null default 0,
  active boolean not null default true,
  reviewed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists area_guide_places_area_idx on public.area_guide_places (lower(area), active);

alter table public.property_stay_file enable row level security;
alter table public.area_guide_places enable row level security;

-- Managers read their own listing's file (so the partner panel can show it). Writes use the RPC.
drop policy if exists "Managing partners and admins can read the stay file" on public.property_stay_file;
create policy "Managing partners and admins can read the stay file"
  on public.property_stay_file for select to authenticated
  using (public.can_manage_property(property_id));

drop policy if exists "Admins can read area guide places" on public.area_guide_places;
create policy "Admins can read area guide places"
  on public.area_guide_places for select to authenticated
  using (public.has_role('admin'));

grant select on public.property_stay_file to authenticated;
grant select on public.area_guide_places to authenticated;

-- ─── Host sign-off ───────────────────────────────────────────────────────────
create or replace function public.save_property_stay_file(
  target_property_id text,
  next_essentials jsonb,
  next_quirks text[],
  confirm_accurate boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  prop_title text;
  item jsonb;
  seen_keys text[] := '{}';
  clean jsonb := '[]'::jsonb;
  clean_quirks text[] := '{}';
  quirk text;
  item_key text;
  item_headline text;
  item_note text;
  item_status text;
  item_label text;
begin
  if actor_id is null or not (public.has_role('partner') or public.has_role('admin')) then
    raise exception 'Only partners can update a Stay File.';
  end if;
  if not public.is_account_active() then
    raise exception 'Your partner account is currently suspended. Contact HAMLET operations.';
  end if;

  select title into prop_title from public.properties where id = target_property_id for update;
  if not found or not public.can_manage_property(target_property_id) then
    raise exception 'Listing not found or you cannot manage it.';
  end if;

  if confirm_accurate is not true then
    raise exception 'Confirm that these details are accurate before saving.';
  end if;

  if next_essentials is null or jsonb_typeof(next_essentials) <> 'array' or jsonb_array_length(next_essentials) > 8 then
    raise exception 'The essentials must be a list of at most 8 items.';
  end if;

  for item in select * from jsonb_array_elements(next_essentials) loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Each essential must be an object.';
    end if;
    item_key := item ->> 'key';
    item_headline := btrim(coalesce(item ->> 'headline', ''));
    item_note := btrim(coalesce(item ->> 'note', ''));
    item_status := nullif(btrim(coalesce(item ->> 'status', '')), '');
    item_label := btrim(coalesce(item ->> 'status_label', ''));

    if item_key is null or item_key not in ('power', 'water', 'internet', 'cooling', 'kitchen', 'security') then
      raise exception 'Unknown essential: %.', coalesce(item_key, 'missing');
    end if;
    if item_key = any (seen_keys) then
      raise exception 'Each essential can appear only once (%).', item_key;
    end if;
    seen_keys := array_append(seen_keys, item_key);
    if char_length(item_headline) < 1 or char_length(item_headline) > 160 then
      raise exception 'Say what % is, in 160 characters or fewer.', item_key;
    end if;
    if char_length(item_note) > 400 then
      raise exception 'The note for % is over 400 characters.', item_key;
    end if;
    if item_status is not null and item_status not in ('ok', 'warn') then
      raise exception 'Status for % must be ok or warn.', item_key;
    end if;
    if (item_status is null) <> (item_label = '') then
      raise exception 'Give % both a status and a short word for it, or neither.', item_key;
    end if;
    if char_length(item_label) > 40 then
      raise exception 'The status word for % is over 40 characters.', item_key;
    end if;

    clean := clean || jsonb_build_array(jsonb_build_object(
      'key', item_key,
      'headline', item_headline,
      'note', item_note,
      'status', item_status,
      'status_label', nullif(item_label, '')
    ));
  end loop;

  foreach quirk in array coalesce(next_quirks, '{}') loop
    quirk := btrim(coalesce(quirk, ''));
    if quirk = '' then continue; end if;
    if char_length(quirk) > 300 then
      raise exception 'Each quirk must be 300 characters or fewer.';
    end if;
    clean_quirks := array_append(clean_quirks, quirk);
  end loop;
  if coalesce(array_length(clean_quirks, 1), 0) > 6 then
    raise exception 'Keep to at most 6 quirks.';
  end if;

  insert into public.property_stay_file (property_id, essentials, quirks, signed_off_by, signed_off_at, updated_at)
  values (target_property_id, clean, clean_quirks, actor_id, now(), now())
  on conflict (property_id) do update
    set essentials = excluded.essentials,
        quirks = excluded.quirks,
        signed_off_by = excluded.signed_off_by,
        signed_off_at = excluded.signed_off_at,
        updated_at = excluded.updated_at;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id,
    case when public.has_role('admin') then 'admin' else 'partner' end,
    'property_stay_file_signoff',
    prop_title,
    format('Signed off Stay File: %s essentials, %s quirks.', jsonb_array_length(clean), coalesce(array_length(clean_quirks, 1), 0))
  );
end;
$$;

revoke all on function public.save_property_stay_file(text, jsonb, text[], boolean) from public, anon;
grant execute on function public.save_property_stay_file(text, jsonb, text[], boolean) to authenticated, service_role;

-- ─── Curated places (admin only) ─────────────────────────────────────────────
create or replace function public.admin_save_area_place(
  place_id uuid,
  place_area text,
  place_category text,
  place_name text,
  place_note text,
  place_distance_label text,
  place_sort_order integer,
  place_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_id uuid := place_id;
begin
  if not public.has_role('admin') then
    raise exception 'Only HAMLET administrators can edit area guides.';
  end if;

  if place_id is null then
    insert into public.area_guide_places (area, category, name, note, distance_label, sort_order, active)
    values (
      btrim(place_area), place_category, btrim(place_name), btrim(coalesce(place_note, '')),
      btrim(coalesce(place_distance_label, '')), coalesce(place_sort_order, 0), coalesce(place_active, true)
    )
    returning id into result_id;
  else
    update public.area_guide_places
       set area = btrim(place_area), category = place_category, name = btrim(place_name),
           note = btrim(coalesce(place_note, '')), distance_label = btrim(coalesce(place_distance_label, '')),
           sort_order = coalesce(place_sort_order, 0), active = coalesce(place_active, true),
           reviewed_at = now()
     where id = place_id;
    if not found then
      raise exception 'Place not found.';
    end if;
  end if;
  return result_id;
end;
$$;

revoke all on function public.admin_save_area_place(uuid, text, text, text, text, text, integer, boolean) from public, anon;
grant execute on function public.admin_save_area_place(uuid, text, text, text, text, text, integer, boolean) to authenticated, service_role;

-- ─── Guest read ──────────────────────────────────────────────────────────────
create or replace function public.get_guest_booking_stay_file(target_booking_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  booking_row public.bookings%rowtype;
  prop_row public.properties%rowtype;
  file_row public.property_stay_file%rowtype;
  has_file boolean;
  places_json jsonb;
begin
  if actor_id is null then
    raise exception 'Sign in to view your Stay File.';
  end if;

  select * into booking_row from public.bookings
   where id = target_booking_id or reference = target_booking_id;
  if not found or booking_row.guest_id <> actor_id then
    raise exception 'Booking not found.';
  end if;
  if booking_row.status not in ('confirmed', 'completed') then
    raise exception 'Your Stay File opens once your booking is confirmed.';
  end if;

  select * into prop_row from public.properties where id = booking_row.property_id;
  select * into file_row from public.property_stay_file where property_id = booking_row.property_id;
  has_file := found and file_row.signed_off_at is not null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'category', g.category,
    'name', g.name,
    'note', g.note,
    'distance_label', g.distance_label
  ) order by g.sort_order, g.name), '[]'::jsonb)
  into places_json
  from public.area_guide_places g
  where g.active and lower(btrim(g.area)) = lower(btrim(prop_row.area));

  return jsonb_build_object(
    'house_rules', to_jsonb(coalesce(prop_row.house_rules, '{}'::text[])),
    'essentials', case when has_file then file_row.essentials else '[]'::jsonb end,
    'quirks', case when has_file then to_jsonb(file_row.quirks) else '[]'::jsonb end,
    'signed_off_at', case when has_file then file_row.signed_off_at else null end,
    'places', places_json
  );
end;
$$;

revoke all on function public.get_guest_booking_stay_file(text) from public, anon;
grant execute on function public.get_guest_booking_stay_file(text) to authenticated;
