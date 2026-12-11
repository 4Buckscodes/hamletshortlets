-- HAMLET-hosted tour videos: allow a fourth tour_video_provider, 'cloudinary'.
--
-- The id is a public id inside HAMLET's own folder (hamlet/tours/<token>), so it can only ever
-- resolve to a file in HAMLET's media account. Delivery links are rebuilt in src/lib/tourVideo.ts
-- from the id and the configured cloud name; the formats here must stay in step with that file.
--
-- Until the signed-upload route exists, only HAMLET admins may attach a hosted video. A partner
-- calling the RPC directly cannot point a listing at another partner's file. The one exception
-- is re-saving the value a listing already has, so editing a listing never fails on its own video.
-- Changing or clearing a hosted video (to nothing, YouTube, Vimeo or Instagram) stays open to the
-- listing's manager, with the same draft / submitted / needs_correction restriction as before.
--
-- Undo: supabase/rollbacks/20261211090000_property_tour_video_hosted.rollback.sql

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
    or (
      tour_video_provider = 'cloudinary'
      and tour_video_id ~ '^hamlet/tours/[A-Za-z0-9_-]{8,40}$'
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

  -- HAMLET-hosted videos are attached by HAMLET staff only (for now). Keeping the value the
  -- listing already has is allowed, so a normal edit that re-sends it still works.
  if clean_provider = 'cloudinary'
     and not public.has_role('admin')
     and not exists (
       select 1
         from public.properties as existing
        where existing.id = target_property_id
          and existing.tour_video_provider = 'cloudinary'
          and existing.tour_video_id = clean_id
     ) then
    raise exception 'HAMLET-hosted videos can only be attached by HAMLET.';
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
