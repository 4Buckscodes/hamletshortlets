-- Partners can keep an approved or paused listing up to date without a new HAMLET review:
-- price, fees, photos, amenities, house rules, bed setup and the tour video. Identity-bearing
-- fields (title, area, address, type, rooms, capacity) stay locked. Existing bookings keep the
-- price they were requested at. Every change is written to the audit log.
create or replace function public.update_live_property_details(
  target_property_id text,
  next_nightly_rate integer,
  next_cleaning_fee integer,
  next_refundable_deposit integer,
  next_bed_setup text,
  next_amenities text[],
  next_house_rules text[],
  next_image_urls text[],
  next_video_provider text default null,
  next_video_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  prop_row public.properties%rowtype;
  clean_provider text := nullif(btrim(coalesce(next_video_provider, '')), '');
  clean_id text := nullif(btrim(coalesce(next_video_id, '')), '');
  changes text[] := '{}';
begin
  if actor_id is null or not (public.has_role('partner') or public.has_role('admin')) then
    raise exception 'Only partners can update a listing.';
  end if;
  if not public.is_account_active() then
    raise exception 'Your partner account is currently suspended. Contact HAMLET operations.';
  end if;

  select * into prop_row from public.properties where id = target_property_id for update;
  if not found or not public.can_manage_property(target_property_id) then
    raise exception 'Listing not found or you cannot manage it.';
  end if;
  if prop_row.status not in ('approved', 'paused') then
    raise exception 'Only live or paused listings can be updated this way.';
  end if;

  if next_nightly_rate is null or next_nightly_rate < 1000 or next_nightly_rate > 10000000 then
    raise exception 'Nightly price must be at least ₦1,000.';
  end if;
  if coalesce(next_cleaning_fee, 0) < 0 or coalesce(next_cleaning_fee, 0) > 10000000
    or coalesce(next_refundable_deposit, 0) < 0 or coalesce(next_refundable_deposit, 0) > 100000000 then
    raise exception 'Fees must be zero or more.';
  end if;
  if coalesce(array_length(next_image_urls, 1), 0) < 1 then
    raise exception 'Keep at least 1 photo on a live listing.';
  end if;
  if array_length(next_image_urls, 1) > 12
    or coalesce(array_length(next_amenities, 1), 0) > 30
    or coalesce(array_length(next_house_rules, 1), 0) > 30 then
    raise exception 'Listing exceeds an allowed item limit.';
  end if;
  if (clean_provider is null) <> (clean_id is null) then
    raise exception 'That does not look like a valid video link.';
  end if;

  if prop_row.nightly_rate is distinct from next_nightly_rate then
    changes := array_append(changes, format('price %s→%s', prop_row.nightly_rate, next_nightly_rate));
  end if;
  if prop_row.cleaning_fee is distinct from coalesce(next_cleaning_fee, 0) then
    changes := array_append(changes, 'cleaning fee');
  end if;
  if prop_row.refundable_deposit is distinct from coalesce(next_refundable_deposit, 0) then
    changes := array_append(changes, 'deposit');
  end if;
  if prop_row.image_urls is distinct from next_image_urls then changes := array_append(changes, 'photos'); end if;
  if prop_row.amenities is distinct from coalesce(next_amenities, '{}') then changes := array_append(changes, 'amenities'); end if;
  if prop_row.house_rules is distinct from coalesce(next_house_rules, '{}') then changes := array_append(changes, 'house rules'); end if;
  if prop_row.bed_setup is distinct from btrim(coalesce(next_bed_setup, '')) then changes := array_append(changes, 'bed setup'); end if;

  begin
    update public.properties
       set nightly_rate = next_nightly_rate,
           cleaning_fee = coalesce(next_cleaning_fee, 0),
           refundable_deposit = coalesce(next_refundable_deposit, 0),
           bed_setup = left(btrim(coalesce(next_bed_setup, '')), 300),
           amenities = coalesce(next_amenities, '{}'),
           house_rules = coalesce(next_house_rules, '{}'),
           image_urls = next_image_urls,
           tour_video_provider = clean_provider,
           tour_video_id = clean_id,
           updated_at = now()
     where id = target_property_id;
  exception when check_violation then
    raise exception 'That does not look like a valid YouTube, Vimeo or Instagram video link.';
  end;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id,
    case when public.has_role('admin') then 'admin' else 'partner' end,
    'property_live_update',
    prop_row.title,
    case when array_length(changes, 1) is null then 'Partner saved the live listing with no field changes.'
         else 'Partner updated live listing: ' || array_to_string(changes, ', ') end
  );
end;
$$;

revoke all on function public.update_live_property_details(text, integer, integer, integer, text, text[], text[], text[], text, text) from public, anon;
grant execute on function public.update_live_property_details(text, integer, integer, integer, text, text[], text[], text[], text, text) to authenticated, service_role;
