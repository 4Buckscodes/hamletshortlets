-- Internal request ledger for marketplace inventory fulfilled by external providers.
-- These requests use the normal HAMLET guest journey without inserting provider listings
-- into public.properties or claiming the provider stay is a HAMLET-owned listing.

create table if not exists public.external_booking_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  provider text not null default 'rayprop' check (provider = 'rayprop'),
  provider_listing_id text not null,
  property_title text not null,
  location_label text,
  guest_id uuid not null references public.profiles(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  guest_count integer not null check (guest_count between 1 and 20),
  special_requests text,
  availability_status text not null default 'needs_confirmation'
    check (availability_status in ('available', 'unavailable', 'needs_confirmation')),
  status text not null default 'requested'
    check (status in ('requested', 'checking', 'declined', 'cancelled')),
  share_session_key text,
  share_token_input text,
  operator_note text,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint external_booking_requests_dates_check check (check_out > check_in),
  constraint external_booking_requests_listing_id_check check (
    length(btrim(provider_listing_id)) between 1 and 80
  ),
  constraint external_booking_requests_title_check check (
    length(btrim(property_title)) between 1 and 180
  )
);

create index if not exists external_booking_requests_guest_created_idx
  on public.external_booking_requests (guest_id, created_at desc);

create index if not exists external_booking_requests_provider_listing_idx
  on public.external_booking_requests (provider, provider_listing_id, check_in, check_out);

create unique index if not exists external_booking_requests_active_intent_uidx
  on public.external_booking_requests (guest_id, provider, provider_listing_id, check_in, check_out)
  where status in ('requested', 'checking');

alter table public.external_booking_requests enable row level security;

revoke all on public.external_booking_requests from public, anon;
grant select, insert, update on public.external_booking_requests to authenticated;
grant all on public.external_booking_requests to service_role;

drop policy if exists "Guests can read their external booking requests" on public.external_booking_requests;
create policy "Guests can read their external booking requests"
  on public.external_booking_requests for select
  to authenticated
  using (guest_id = (select auth.uid()));

drop policy if exists "Admins can read external booking requests" on public.external_booking_requests;
create policy "Admins can read external booking requests"
  on public.external_booking_requests for select
  to authenticated
  using (public.has_role('admin') and public.is_account_active());

drop policy if exists "Guests can create their own external booking requests" on public.external_booking_requests;
create policy "Guests can create their own external booking requests"
  on public.external_booking_requests for insert
  to authenticated
  with check (
    guest_id = (select auth.uid())
    and public.has_role('guest')
    and public.is_account_active()
    and provider = 'rayprop'
    and status = 'requested'
  );

drop policy if exists "Guests can cancel their own external booking requests" on public.external_booking_requests;
create policy "Guests can cancel their own external booking requests"
  on public.external_booking_requests for update
  to authenticated
  using (
    guest_id = (select auth.uid())
    and status = 'requested'
  )
  with check (
    guest_id = (select auth.uid())
    and status = 'cancelled'
  );

drop policy if exists "Admins can update external booking requests" on public.external_booking_requests;
create policy "Admins can update external booking requests"
  on public.external_booking_requests for update
  to authenticated
  using (public.has_role('admin') and public.is_account_active())
  with check (public.has_role('admin') and public.is_account_active());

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
  event_label text;
  clean_note text := nullif(btrim(coalesce(transition_note, '')), '');
begin
  if actor_id is null then
    raise exception 'Sign in to update this booking request.';
  end if;

  select role, full_name into actor_role, actor_name
    from public.profiles where id = actor_id;

  if actor_role is null or not public.is_account_active() then
    raise exception 'An active HAMLET account is required.';
  end if;

  select * into request_row
    from public.external_booking_requests
    where id = target_request_id
    for update;

  if not found then
    raise exception 'Booking request not found.';
  end if;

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
    set status = next_status,
        operator_note = case when actor_role = 'admin' then coalesce(clean_note, operator_note) else operator_note end,
        updated_at = now(),
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'HAMLET user') || ' (' || actor_role || ')',
          'detail', clean_note
        ))
    where id = request_row.id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      actor_role,
      'external_booking_' || next_status,
      request_row.reference,
      'Provider: ' || request_row.provider
        || '; listing: ' || request_row.provider_listing_id
        || '; property: ' || request_row.property_title
        || '; previous status: ' || request_row.status
        || '; new status: ' || next_status
        || case when clean_note is null then '' else '; ' || clean_note end
    );
end;
$$;

revoke all on function public.transition_external_booking_request(uuid, text, text) from public, anon;
grant execute on function public.transition_external_booking_request(uuid, text, text) to authenticated;
