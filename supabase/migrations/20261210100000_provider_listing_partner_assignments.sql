-- Assign external-provider inventory to one accountable HAMLET partner.
-- Provider listing identifiers remain private; partners receive only requests for their assignment.

create table if not exists public.provider_listing_partner_assignments (
  provider text not null check (provider = 'rayprop'),
  provider_listing_id text not null check (length(btrim(provider_listing_id)) between 1 and 80),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid not null references public.profiles(id) on delete restrict,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (provider, provider_listing_id)
);

create index if not exists provider_listing_partner_assignments_partner_idx
  on public.provider_listing_partner_assignments (partner_id, active);

alter table public.provider_listing_partner_assignments enable row level security;
revoke all on public.provider_listing_partner_assignments from public, anon, authenticated;
grant all on public.provider_listing_partner_assignments to service_role;

-- Admin-only directory: return only active partner accounts, not guest/customer accounts.
create or replace function public.admin_list_provider_assignment_partners()
returns table(partner_id uuid, full_name text, company text, primary_role text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;

  return query
  select p.id, p.full_name,
    coalesce(nullif(m.company, ''), nullif(p.company, ''), p.full_name),
    m.primary_role
  from public.profiles p
  left join public.partner_network_memberships m on m.user_id = p.id and m.status = 'active'
  where p.account_status = 'active'
    and (p.role = 'partner' or m.user_id is not null)
  order by coalesce(nullif(m.company, ''), nullif(p.company, ''), p.full_name), p.full_name;
end;
$$;

revoke all on function public.admin_list_provider_assignment_partners() from public, anon;
grant execute on function public.admin_list_provider_assignment_partners() to authenticated;

-- target_partner_id = NULL removes the active assignment.
create or replace function public.admin_assign_provider_listing(
  target_provider text,
  target_listing_id text,
  target_partner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  partner_label text;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;
  if target_provider is null or target_provider <> 'rayprop'
    or target_listing_id is null
    or length(btrim(target_listing_id)) not between 1 and 80 then
    raise exception 'Choose a valid provider listing.';
  end if;
  if not exists (
    select 1 from public.provider_listings l
    where l.provider = target_provider and l.listing_id = btrim(target_listing_id)
  ) then
    raise exception 'This provider listing is no longer in HAMLET inventory. Refresh the listing first.';
  end if;

  if target_partner_id is null then
    update public.provider_listing_partner_assignments
      set active = false, updated_at = now()
      where provider = target_provider and provider_listing_id = btrim(target_listing_id) and active;
    insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
    values (actor_id, 'admin', 'provider_listing_unassigned', target_provider || ':' || btrim(target_listing_id),
      'Removed active partner assignment.');
    return;
  end if;

  select coalesce(nullif(m.company, ''), nullif(p.company, ''), p.full_name)
    into partner_label
  from public.profiles p
  left join public.partner_network_memberships m on m.user_id = p.id and m.status = 'active'
  where p.id = target_partner_id
    and p.account_status = 'active'
    and (p.role = 'partner' or m.user_id is not null);

  if not found then
    raise exception 'Choose an active HAMLET partner.';
  end if;

  insert into public.provider_listing_partner_assignments(
    provider, provider_listing_id, partner_id, assigned_by, active, assigned_at, updated_at
  ) values (
    target_provider, btrim(target_listing_id), target_partner_id, actor_id, true, now(), now()
  )
  on conflict (provider, provider_listing_id) do update
    set partner_id = excluded.partner_id,
        assigned_by = excluded.assigned_by,
        active = true,
        assigned_at = now(),
        updated_at = now();

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (actor_id, 'admin', 'provider_listing_assigned', target_provider || ':' || btrim(target_listing_id),
    'Assigned to partner ' || target_partner_id::text || ' (' || coalesce(partner_label, 'HAMLET partner') || ').');
end;
$$;

revoke all on function public.admin_assign_provider_listing(text, text, uuid) from public, anon;
grant execute on function public.admin_assign_provider_listing(text, text, uuid) to authenticated;

-- Partners can see only guest-safe request fields for listings currently assigned to them.
create or replace function public.partner_list_external_booking_requests()
returns table(
  id uuid, reference text, property_title text, location_label text,
  guest_name text, guest_phone text, check_in date, check_out date,
  guest_count integer, special_requests text, status text,
  availability_status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_is_admin boolean := coalesce(public.has_role('admin'), false);
  actor_is_partner boolean := exists (
    select 1 from public.profiles p
    where p.id = actor_id and p.role = 'partner'
  ) or exists (
    select 1 from public.partner_network_memberships m
    where m.user_id = actor_id and m.status = 'active'
  );
begin
  if actor_id is null or not public.is_account_active()
    or (not actor_is_admin and not actor_is_partner) then
    raise exception 'Active partner or administrator access required.';
  end if;

  return query
  select r.id, r.reference, r.property_title, r.location_label,
    p.full_name, p.phone, r.check_in, r.check_out, r.guest_count,
    r.special_requests, r.status, s.availability_status, r.created_at
  from public.external_booking_requests r
  join public.external_booking_request_sources s on s.request_id = r.id
  left join public.provider_listing_partner_assignments a
    on a.provider = s.provider and a.provider_listing_id = s.provider_listing_id
   and a.partner_id = actor_id and a.active
  left join public.profiles p on p.id = r.guest_id
  where actor_is_admin or a.partner_id is not null
  order by r.created_at desc;
end;
$$;

revoke all on function public.partner_list_external_booking_requests() from public, anon;
grant execute on function public.partner_list_external_booking_requests() to authenticated;

-- Replace admin-only decision guard with assignment-aware authorisation.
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
  actor_role text;
  request_row public.external_booking_requests%rowtype;
  source_row public.external_booking_request_sources%rowtype;
  clean_note text := nullif(btrim(coalesce(decision_note, '')), '');
  event_label text;
  next_request_status text;
  next_availability_status text;
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active account to manage this provider booking request.';
  end if;
  if decision is null or decision not in ('check_availability', 'mark_available', 'mark_unavailable', 'decline_request') then
    raise exception 'Unsupported provider booking decision.';
  end if;
  if decision in ('mark_unavailable', 'decline_request') and length(coalesce(clean_note, '')) < 4 then
    raise exception 'Add a short reason before declining this request.';
  end if;

  select * into request_row
    from public.external_booking_requests
    where id = target_request_id
    for update;
  if not found then raise exception 'Booking request not found.'; end if;

  select * into source_row
    from public.external_booking_request_sources
    where request_id = target_request_id
    for update;
  if not found then raise exception 'Provider request source not found.'; end if;

  if public.has_role('admin') then
    actor_role := 'admin';
  elsif (
    exists (select 1 from public.profiles p where p.id = actor_id and p.role = 'partner')
    or exists (select 1 from public.partner_network_memberships m where m.user_id = actor_id and m.status = 'active')
  ) and exists (
    select 1 from public.provider_listing_partner_assignments a
    where a.provider = source_row.provider
      and a.provider_listing_id = source_row.provider_listing_id
      and a.partner_id = actor_id and a.active
  ) then
    actor_role := 'partner';
  else
    raise exception 'You are not assigned to manage this provider listing.';
  end if;

  select full_name into actor_name from public.profiles where id = actor_id;
  if request_row.status not in ('requested', 'checking') then
    raise exception 'This request is already closed and cannot be changed.';
  end if;

  next_request_status := request_row.status;
  next_availability_status := source_row.availability_status;
  case decision
    when 'check_availability' then
      if request_row.status <> 'requested' then raise exception 'This request is already being checked.'; end if;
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
    set status = next_request_status, updated_at = now()
    where id = target_request_id;
  update public.external_booking_request_sources
    set availability_status = next_availability_status,
        operator_note = case when clean_note is not null then clean_note else operator_note end,
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(), 'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'HAMLET user') || ' (' || actor_role || ')',
          'detail', clean_note
        ))
    where request_id = target_request_id;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id, actor_role, 'external_booking_' || decision, request_row.reference,
    'Provider: ' || source_row.provider || '; listing: ' || source_row.provider_listing_id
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


-- Admin view of current assignments, kept separate from the partner-facing request RPC.
create or replace function public.admin_list_provider_listing_assignments()
returns table(provider text, provider_listing_id text, partner_id uuid, partner_name text, company text)
language plpgsql
security definer
set search_path = ''
as $
begin
  if (select auth.uid()) is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;
  return query
  select a.provider, a.provider_listing_id, a.partner_id, p.full_name,
    coalesce(nullif(m.company, ''), nullif(p.company, ''), p.full_name)
  from public.provider_listing_partner_assignments a
  join public.profiles p on p.id = a.partner_id
  left join public.partner_network_memberships m on m.user_id = p.id and m.status = 'active'
  where a.active
  order by a.provider, a.provider_listing_id;
end;
$;
revoke all on function public.admin_list_provider_listing_assignments() from public, anon;
grant execute on function public.admin_list_provider_listing_assignments() to authenticated;

notify pgrst, 'reload schema';
