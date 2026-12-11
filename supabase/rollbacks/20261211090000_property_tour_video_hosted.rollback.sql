-- Undo for 20261211090000_property_tour_video_hosted.sql. Not a migration: run it by hand only if
-- HAMLET-hosted tour videos have to be removed.
-- Any listing that has a HAMLET-hosted video loses it (the column is cleared), because the old
-- constraint cannot hold the 'cloudinary' provider. The uploaded files themselves stay in the
-- media account. Restores the constraint and the RPC exactly as in 20261124090000_property_tour_video.sql.
begin;

update public.properties
   set tour_video_provider = null,
       tour_video_id = null
 where tour_video_provider = 'cloudinary';

alter table public.properties
  drop constraint if exists properties_tour_video_format;
alter table public.properties
  add constraint properties_tour_video_format
  check (
    (tour_video_provider is null and tour_video_id is null)
    or (
      tour_video_provider = 'youtube'
      and tour_video_id ~ '^[A-Za-z0-9_-]{11}$'
    )
    or (
      tour_video_provider = 'vimeo'
      and tour_video_id ~ '^[0-9]{5,12}(:[a-f0-9]{6,16})?$'
    )
    or (
      tour_video_provider = 'instagram'
      and tour_video_id ~ '^(p|reel|tv):[A-Za-z0-9_-]{6,30}$'
    )
  );

create or replace function public.set_partner_property_video(
  target_property_id text,
  video_provider text,
  video_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  clean_provider text := nullif(btrim(coalesce(video_provider, '')), '');
  clean_id text := nullif(btrim(coalesce(video_id, '')), '');
begin
  if actor_id is null or not (public.has_role('partner') or public.has_role('admin')) then
    raise exception 'Only partners can attach a video to a property.';
  end if;

  if not public.is_account_active() then
    raise exception 'Your partner account is currently suspended. Contact HAMLET operations.';
  end if;

  -- Blank provider and id together clears the video; anything else must satisfy the table check.
  if (clean_provider is null) <> (clean_id is null) then
    raise exception 'That does not look like a valid video link.';
  end if;

  -- Approved listings are live: changing their media goes through admin review, not this RPC.
  begin
    update public.properties
       set tour_video_provider = clean_provider,
           tour_video_id = clean_id,
           updated_at = now()
     where id = target_property_id
       and status in ('draft', 'submitted', 'needs_correction')
       and public.can_manage_property(id);
  exception when check_violation then
    raise exception 'That does not look like a valid YouTube, Vimeo or Instagram video link.';
  end;

  if not found then
    raise exception 'Property not found, not editable, or you cannot manage it.';
  end if;
end;
$$;

revoke all on function public.set_partner_property_video(text, text, text) from public, anon;
grant execute on function public.set_partner_property_video(text, text, text) to authenticated, service_role;

commit;
