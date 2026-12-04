-- Internal request ledger for marketplace inventory fulfilled through an API provider.
-- Guest-visible request data is separated from provider identity and listing IDs.
-- Provider listings are never inserted into public.properties.

create table if not exists public.external_booking_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  property_title text not null,
  location_label text,
  guest_id uuid not null references public.profiles(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  guest_count integer not null check (guest_count between 1 and 20),
  special_requests text,
  status text not null default 'requested'
    check (status in ('requested', 'checking', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint external_booking_requests_dates_check check (check_out > check_in),
  constraint external_booking_requests_title_check check (
    length(btrim(property_title)) between 1 and 180
  )
);

create table if not exists public.external_booking_request_sources (
  request_id uuid primary key
    references public.external_booking_requests(id) on delete cascade,
  provider text not null check (provider = 'rayprop'),
  provider_listing_id text not null check (
    length(btrim(provider_listing_id)) between 1 and 80
  ),
  availability_status text not null default 'needs_confirmation'
    check (availability_status in ('available', 'unavailable', 'needs_confirmation')),
  share_session_key text,
  share_token_input text,
  operator_note text,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint external_booking_request_source_listing_unique unique (provider, provider_listing_id, request_id)
);

create index if not exists external_booking_requests_guest_created_idx
  on public.external_booking_requests (guest_id, created_at desc);

create index if not exists external_booking_request_sources_listing_idx
  on public.external_booking_request_sources (provider, provider_listing_id);

alter table public.external_booking_requests enable row level security;
alter table public.external_booking_request_sources enable row level security;

revoke all on public.external_booking_requests from public, anon, authenticated;
revoke all on public.external_booking_request_sources from public, anon, authenticated;

-- Guests can read only the safe columns needed by the My Bookings screen.
grant select (id, reference, property_title, location_label, guest_id, check_in, check_out, guest_count, status, created_at)
  on public.external_booking_requests to authenticated;

grant all on public.external_booking_requests, public.external_booking_request_sources to service_role;

drop policy if exists "Guests can read their external booking requests" on public.external_booking_requests;
create policy "Guests can read their external booking requests"
  on public.external_booking_requests for select
  to authenticated
  using (guest_id = (select auth.uid()));

drop policy if exists "Admins can read external booking request sources" on public.external_booking_request_sources;
create policy "Admins can read external booking request sources"
  on public.external_booking_request_sources for select
  to authenticated
  using (public.has_role('admin') and public.is_account_active());

create or replace function public.create_external_booking_request(
  requested_reference text,
  requested_provider_listing_id text,
  requested_property_title text,
  requested_location_label text,
  requested_check_in date,
  requested_check_out date,
  requested_guest_count integer,
  requested_special_requests text default null,
  requested_availability_status text default 'needs_confirmation',
  requested_share_session_key text default null,
  requested_share_token_input text default null
)
returns table(request_id uuid, booking_reference text, request_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  found_request public.external_booking_requests%rowtype;
  new_request public.external_booking_requests%rowtype;
  lock_key text;
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active HAMLET guest account to send a booking request.';
  end if;

  select role into actor_role from public.profiles where id = actor_id;
  if actor_role is distinct from 'guest' then
    raise exception 'Booking requests require a guest account.';
  end if;

  if requested_reference is null
    or requested_reference !~ '^HML-[A-Z0-9]{10}
    or requested_provider_listing_id is null
    or length(btrim(requested_provider_listing_id)) not between 1 and 80
    or requested_property_title is null
    or length(btrim(requested_property_title)) not between 1 and 180
    or requested_check_in is null
    or requested_check_out is null
    or requested_check_in < (now() at time zone 'Africa/Lagos')::date
    or requested_check_out <= requested_check_in
    or requested_guest_count is null
    or requested_guest_count not between 1 and 20
    or requested_availability_status is null
    or requested_availability_status not in ('available', 'unavailable', 'needs_confirmation') then
    raise exception 'The booking request details are invalid. Refresh the stay and try again.';
  end if;

  lock_key := actor_id::text || ':' || requested_provider_listing_id || ':' ||
    requested_check_in::text || ':' || requested_check_out::text;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lock_key, 0));

  select r.* into found_request
    from public.external_booking_requests r
    join public.external_booking_request_sources s on s.request_id = r.id
    where r.guest_id = actor_id
      and s.provider = 'rayprop'
      and s.provider_listing_id = requested_provider_listing_id
      and r.check_in = requested_check_in
      and r.check_out = requested_check_out
      and r.status in ('requested', 'checking')
    order by r.created_at desc
    limit 1;

  if found_request.id is not null then
    return query select found_request.id, found_request.reference, found_request.status;
    return;
  end if;

  insert into public.external_booking_requests (
    reference, property_title, location_label, guest_id,
    check_in, check_out, guest_count, special_requests, status
  )
  values (
    requested_reference, btrim(requested_property_title),
    nullif(btrim(coalesce(requested_location_label, '')), ''),
    actor_id, requested_check_in, requested_check_out,
    requested_guest_count,
    nullif(left(btrim(coalesce(requested_special_requests, '')), 1000), ''),
    'requested'
  )
  returning * into new_request;

  insert into public.external_booking_request_sources (
    request_id, provider, provider_listing_id, availability_status,
    share_session_key, share_token_input, timeline
  )
  values (
    new_request.id, 'rayprop', btrim(requested_provider_listing_id),
    requested_availability_status,
    nullif(left(btrim(coalesce(requested_share_session_key, '')), 128), ''),
    nullif(left(btrim(coalesce(requested_share_token_input, '')), 120), ''),
    jsonb_build_array(jsonb_build_object(
      'at', now(),
      'label', 'Booking request received',
      'actor', 'HAMLET system',
      'detail', 'Awaiting internal availability and pricing confirmation'
    ))
  );

  insert into public.admin_notifications (
    event_type, title, message, target_type, target_id, payload
  )
  values (
    'external_booking_requested',
    'New booking request',
    'A guest has requested ' || new_request.property_title || ' for '
      || requested_check_in::text || ' to ' || requested_check_out::text || '.',
    'external_booking_request',
    new_request.id::text,
    jsonb_build_object(
      'request_id', new_request.id,
      'reference', new_request.reference,
      'property_title', new_request.property_title,
      'provider', 'rayprop',
      'provider_listing_id', btrim(requested_provider_listing_id),
      'guest_id', actor_id,
      'check_in', requested_check_in,
      'check_out', requested_check_out,
      'guest_count', requested_guest_count
    )
  );

  return query select new_request.id, new_request.reference, new_request.status;
end;
$$;

revoke all on function public.create_external_booking_request(
  text, text, text, text, date, date, integer, text, text, text, text
) from public, anon;
grant execute on function public.create_external_booking_request(
  text, text, text, text, date, date, integer, text, text, text, text
) to authenticated;

create or replace function public.admin_list_external_booking_requests()
returns table(
  id uuid,
  reference text,
  property_title text,
  location_label text,
  guest_id uuid,
  guest_name text,
  guest_phone text,
  check_in date,
  check_out date,
  guest_count integer,
  status text,
  provider text,
  provider_listing_id text,
  availability_status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not public.has_role('admin')
    or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;

  return query
  select r.id, r.reference, r.property_title, r.location_label, r.guest_id,
    p.full_name, p.phone, r.check_in, r.check_out, r.guest_count, r.status,
    s.provider, s.provider_listing_id, s.availability_status, r.created_at
  from public.external_booking_requests r
  join public.external_booking_request_sources s on s.request_id = r.id
  left join public.profiles p on p.id = r.guest_id
  order by r.created_at desc;
end;
$$;

revoke all on function public.admin_list_external_booking_requests() from public, anon;
grant execute on function public.admin_list_external_booking_requests() to authenticated;

create or replace function public.transition_external_booking_request(
  target_request_id uuid,
  next_status text,
  transition_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  actor_name text;
  request_row public.external_booking_requests%rowtype;
  source_row public.external_booking_request_sources%rowtype;
  event_label text;
  clean_note text := nullif(btrim(coalesce(transition_note, '')), '');
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active account to update this booking request.';
  end if;

  select role, full_name into actor_role, actor_name
    from public.profiles where id = actor_id;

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

  if actor_role = 'guest' then
    if request_row.guest_id <> actor_id
      or request_row.status <> 'requested'
      or next_status <> 'cancelled' then
      raise exception 'Guests may only cancel their own open booking requests.';
    end if;
    event_label := 'Booking request cancelled by guest';
  elsif actor_role = 'admin' then
    if request_row.status = 'requested' and next_status = 'checking' then
      event_label := 'HAMLET is checking this booking request';
    elsif request_row.status in ('requested', 'checking') and next_status = 'declined' then
      event_label := 'Booking request declined by HAMLET';
    elsif request_row.status = 'checking' and next_status = 'requested' then
      event_label := 'Booking request returned to the queue';
    else
      raise exception 'Invalid booking request transition from % to %.', request_row.status, next_status;
    end if;
  else
    raise exception 'This account role cannot update booking requests.';
  end if;

  update public.external_booking_requests
    set status = next_status, updated_at = now()
    where id = request_row.id;

  update public.external_booking_request_sources
    set operator_note = case when actor_role = 'admin' then coalesce(clean_note, operator_note) else operator_note end,
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'HAMLET user') || ' (' || actor_role || ')',
          'detail', clean_note
        ))
    where request_id = request_row.id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      actor_role,
      'external_booking_' || next_status,
      request_row.reference,
      'Provider: ' || source_row.provider
        || '; listing: ' || source_row.provider_listing_id
        || '; property: ' || request_row.property_title
        || '; previous status: ' || request_row.status
        || '; new status: ' || next_status
        || case when clean_note is null then '' else '; ' || clean_note end
    );
end;
$$;

revoke all on function public.transition_external_booking_request(uuid, text, text) from public, anon;
grant execute on function public.transition_external_booking_request(uuid, text, text) to authenticated;

    or requested_provider_listing_id is null
    or length(btrim(requested_provider_listing_id)) not between 1 and 80
    or requested_property_title is null
    or length(btrim(requested_property_title)) not between 1 and 180
    or requested_check_in is null
    or requested_check_out is null
    or requested_check_in < (now() at time zone 'Africa/Lagos')::date
    or requested_check_out <= requested_check_in
    or requested_guest_count not between 1 and 20
    or requested_availability_status not in ('available', 'unavailable', 'needs_confirmation') then
    raise exception 'The booking request details are invalid. Refresh the stay and try again.';
  end if;

  lock_key := actor_id::text || ':' || requested_provider_listing_id || ':' ||
    requested_check_in::text || ':' || requested_check_out::text;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lock_key, 0));

  select r.* into found_request
    from public.external_booking_requests r
    join public.external_booking_request_sources s on s.request_id = r.id
    where r.guest_id = actor_id
      and s.provider = 'rayprop'
      and s.provider_listing_id = requested_provider_listing_id
      and r.check_in = requested_check_in
      and r.check_out = requested_check_out
      and r.status in ('requested', 'checking')
    order by r.created_at desc
    limit 1;

  if found_request.id is not null then
    return query select found_request.id, found_request.reference, found_request.status;
    return;
  end if;

  insert into public.external_booking_requests (
    reference, property_title, location_label, guest_id,
    check_in, check_out, guest_count, special_requests, status
  )
  values (
    requested_reference, btrim(requested_property_title),
    nullif(btrim(coalesce(requested_location_label, '')), ''),
    actor_id, requested_check_in, requested_check_out,
    requested_guest_count,
    nullif(left(btrim(coalesce(requested_special_requests, '')), 1000), ''),
    'requested'
  )
  returning * into new_request;

  insert into public.external_booking_request_sources (
    request_id, provider, provider_listing_id, availability_status,
    share_session_key, share_token_input, timeline
  )
  values (
    new_request.id, 'rayprop', btrim(requested_provider_listing_id),
    requested_availability_status,
    nullif(left(btrim(coalesce(requested_share_session_key, '')), 128), ''),
    nullif(left(btrim(coalesce(requested_share_token_input, '')), 120), ''),
    jsonb_build_array(jsonb_build_object(
      'at', now(),
      'label', 'Booking request received',
      'actor', 'HAMLET system',
      'detail', 'Awaiting internal availability and pricing confirmation'
    ))
  );

  insert into public.admin_notifications (
    event_type, title, message, target_type, target_id, payload
  )
  values (
    'external_booking_requested',
    'New booking request',
    'A guest has requested ' || new_request.property_title || ' for '
      || requested_check_in::text || ' to ' || requested_check_out::text || '.',
    'external_booking_request',
    new_request.id::text,
    jsonb_build_object(
      'request_id', new_request.id,
      'reference', new_request.reference,
      'property_title', new_request.property_title,
      'provider', 'rayprop',
      'provider_listing_id', btrim(requested_provider_listing_id),
      'guest_id', actor_id,
      'check_in', requested_check_in,
      'check_out', requested_check_out,
      'guest_count', requested_guest_count
    )
  );

  return query select new_request.id, new_request.reference, new_request.status;
end;
$$;

revoke all on function public.create_external_booking_request(
  text, text, text, text, date, date, integer, text, text, text, text
) from public, anon;
grant execute on function public.create_external_booking_request(
  text, text, text, text, date, date, integer, text, text, text, text
) to authenticated;

create or replace function public.admin_list_external_booking_requests()
returns table(
  id uuid,
  reference text,
  property_title text,
  location_label text,
  guest_id uuid,
  guest_name text,
  guest_phone text,
  check_in date,
  check_out date,
  guest_count integer,
  status text,
  provider text,
  provider_listing_id text,
  availability_status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not public.has_role('admin')
    or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;

  return query
  select r.id, r.reference, r.property_title, r.location_label, r.guest_id,
    p.full_name, p.phone, r.check_in, r.check_out, r.guest_count, r.status,
    s.provider, s.provider_listing_id, s.availability_status, r.created_at
  from public.external_booking_requests r
  join public.external_booking_request_sources s on s.request_id = r.id
  left join public.profiles p on p.id = r.guest_id
  order by r.created_at desc;
end;
$$;

revoke all on function public.admin_list_external_booking_requests() from public, anon;
grant execute on function public.admin_list_external_booking_requests() to authenticated;

create or replace function public.transition_external_booking_request(
  target_request_id uuid,
  next_status text,
  transition_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  actor_name text;
  request_row public.external_booking_requests%rowtype;
  source_row public.external_booking_request_sources%rowtype;
  event_label text;
  clean_note text := nullif(btrim(coalesce(transition_note, '')), '');
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active account to update this booking request.';
  end if;

  select role, full_name into actor_role, actor_name
    from public.profiles where id = actor_id;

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

  if actor_role = 'guest' then
    if request_row.guest_id <> actor_id
      or request_row.status <> 'requested'
      or next_status <> 'cancelled' then
      raise exception 'Guests may only cancel their own open booking requests.';
    end if;
    event_label := 'Booking request cancelled by guest';
  elsif actor_role = 'admin' then
    if request_row.status = 'requested' and next_status = 'checking' then
      event_label := 'HAMLET is checking this booking request';
    elsif request_row.status in ('requested', 'checking') and next_status = 'declined' then
      event_label := 'Booking request declined by HAMLET';
    elsif request_row.status = 'checking' and next_status = 'requested' then
      event_label := 'Booking request returned to the queue';
    else
      raise exception 'Invalid booking request transition from % to %.', request_row.status, next_status;
    end if;
  else
    raise exception 'This account role cannot update booking requests.';
  end if;

  update public.external_booking_requests
    set status = next_status, updated_at = now()
    where id = request_row.id;

  update public.external_booking_request_sources
    set operator_note = case when actor_role = 'admin' then coalesce(clean_note, operator_note) else operator_note end,
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'HAMLET user') || ' (' || actor_role || ')',
          'detail', clean_note
        ))
    where request_id = request_row.id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      actor_role,
      'external_booking_' || next_status,
      request_row.reference,
      'Provider: ' || source_row.provider
        || '; listing: ' || source_row.provider_listing_id
        || '; property: ' || request_row.property_title
        || '; previous status: ' || request_row.status
        || '; new status: ' || next_status
        || case when clean_note is null then '' else '; ' || clean_note end
    );
end;
$$;

revoke all on function public.transition_external_booking_request(uuid, text, text) from public, anon;
grant execute on function public.transition_external_booking_request(uuid, text, text) to authenticated;
