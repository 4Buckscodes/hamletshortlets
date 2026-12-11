-- Keep external booking lifecycle and provider availability as separate decisions.
-- Only admins can manage provider requests until provider listings have an explicit partner owner mapping.

create or replace function public.manage_external_booking_request(
  target_request_id uuid,
  decision text,
  decision_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_name text;
  request_row public.external_booking_requests%rowtype;
  source_row public.external_booking_request_sources%rowtype;
  clean_note text := nullif(btrim(coalesce(decision_note, '')), '');
  event_label text;
  next_request_status text;
  next_availability_status text;
begin
  if actor_id is null or not public.is_account_active()
    or not public.has_role('admin') then
    raise exception 'Administrator access required to manage provider booking requests.';
  end if;

  if decision is null or decision not in ('check_availability', 'mark_available', 'mark_unavailable', 'decline_request') then
    raise exception 'Unsupported provider booking decision.';
  end if;

  if decision in ('mark_unavailable', 'decline_request') and length(coalesce(clean_note, '')) < 4 then
    raise exception 'Add a short reason before declining this request.';
  end if;

  select full_name into actor_name
    from public.profiles
    where id = actor_id;

  select * into request_row
    from public.external_booking_requests
    where id = target_request_id
    for update;

  if not found then
    raise exception 'Booking request not found.';
  end if;

  select * into source_row
    from public.external_booking_request_sources
    where request_id = target_request_id
    for update;

  if request_row.status not in ('requested', 'checking') then
    raise exception 'This request is already closed and cannot be changed.';
  end if;

  next_request_status := request_row.status;
  next_availability_status := source_row.availability_status;

  case decision
    when 'check_availability' then
      if request_row.status <> 'requested' then
        raise exception 'This request is already being checked.';
      end if;
      next_request_status := 'checking';
      event_label := 'Availability check started';
    when 'mark_available' then
      next_availability_status := 'available';
      event_label := 'Provider availability marked available';
    when 'mark_unavailable' then
      next_availability_status := 'unavailable';
      next_request_status := 'declined';
      event_label := 'Marked unavailable; request declined';
    when 'decline_request' then
      next_request_status := 'declined';
      event_label := 'Booking request declined';
  end case;

  update public.external_booking_requests
    set status = next_request_status,
        updated_at = now()
    where id = target_request_id;

  update public.external_booking_request_sources
    set availability_status = next_availability_status,
        operator_note = case when clean_note is not null then clean_note else operator_note end,
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'HAMLET admin') || ' (admin)',
          'detail', clean_note
        ))
    where request_id = target_request_id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id,
    'admin',
    'external_booking_' || decision,
    request_row.reference,
    'Provider: ' || source_row.provider
      || '; listing: ' || source_row.provider_listing_id
      || '; previous request status: ' || request_row.status
      || '; new request status: ' || next_request_status
      || '; previous availability: ' || source_row.availability_status
      || '; new availability: ' || next_availability_status
      || case when clean_note is null then '' else '; ' || clean_note end
  );
end;
$$;

revoke all on function public.manage_external_booking_request(uuid, text, text) from public, anon;
grant execute on function public.manage_external_booking_request(uuid, text, text) to authenticated;
