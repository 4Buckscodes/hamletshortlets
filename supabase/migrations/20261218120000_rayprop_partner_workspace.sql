-- RayProp partner workspace assignment and availability response workflow.
-- Provider identity and listing identifiers remain hidden from guests and ordinary partners.

create table if not exists public.provider_partner_assignments (
  provider text primary key check (provider = 'rayprop'),
  partner_user_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid not null references public.profiles(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.provider_partner_assignments enable row level security;
revoke all on public.provider_partner_assignments from public, anon, authenticated;
grant all on public.provider_partner_assignments to service_role;

alter table public.external_booking_request_sources
  add column if not exists assigned_partner_id uuid references public.profiles(id) on delete set null;

create index if not exists external_booking_sources_assigned_partner_idx
  on public.external_booking_request_sources (assigned_partner_id, created_at desc);

-- Backfill existing RayProp requests when the provider account is assigned later.
create or replace function public.admin_assign_provider_partner(
  target_provider text,
  target_partner_user_id uuid,
  assignment_active boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  partner_profile public.profiles%rowtype;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;
  if target_provider <> 'rayprop' then
    raise exception 'Unsupported provider.';
  end if;

  if assignment_active then
    select * into partner_profile
      from public.profiles
      where id = target_partner_user_id
        and account_status = 'active'
        and (role = 'partner' or exists (
          select 1 from public.partner_network_memberships m
          where m.user_id = target_partner_user_id and m.status = 'active'
        ));
    if not found then
      raise exception 'The selected account must be an active HAMLET Partner Network member.';
    end if;

    insert into public.provider_partner_assignments(provider, partner_user_id, assigned_by, active, updated_at)
    values (target_provider, target_partner_user_id, actor_id, true, now())
    on conflict (provider) do update
      set partner_user_id = excluded.partner_user_id,
          assigned_by = excluded.assigned_by,
          active = true,
          updated_at = now();

    update public.external_booking_request_sources
      set assigned_partner_id = target_partner_user_id
      where provider = target_provider;
  else
    update public.provider_partner_assignments
      set active = false, assigned_by = actor_id, updated_at = now()
      where provider = target_provider;
    update public.external_booking_request_sources
      set assigned_partner_id = null
      where provider = target_provider;
  end if;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'admin', 'provider_partner_assignment',
    target_provider,
    case when assignment_active
      then 'Assigned provider workspace to partner account ' || target_partner_user_id::text
      else 'Deactivated provider partner assignment'
    end
  );
end;
$$;

revoke all on function public.admin_assign_provider_partner(text, uuid, boolean) from public, anon;
grant execute on function public.admin_assign_provider_partner(text, uuid, boolean) to authenticated;


create or replace function public.admin_list_rayprop_partner_accounts()
returns table(user_id uuid, full_name text, company text, is_assigned boolean)
language plpgsql
security definer
set search_path = ''
as $rayprop$
begin
  if (select auth.uid()) is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;
  return query
  select p.id, p.full_name, coalesce(m.company, p.company, 'HAMLET Partner'),
         coalesce(a.active and a.partner_user_id = p.id, false)
  from public.profiles p
  join public.partner_network_memberships m on m.user_id = p.id and m.status = 'active'
  left join public.provider_partner_assignments a on a.provider = 'rayprop' and a.active
  where p.account_status = 'active'
  order by p.full_name;
end;
$rayprop$;
revoke all on function public.admin_list_rayprop_partner_accounts() from public, anon;
grant execute on function public.admin_list_rayprop_partner_accounts() to authenticated;

-- Partner sees only the RayProp queue assigned to their own active account.
create or replace function public.partner_list_rayprop_booking_requests()
returns table(
  id uuid,
  reference text,
  property_title text,
  location_label text,
  check_in date,
  check_out date,
  guest_count integer,
  status text,
  availability_status text,
  operator_note text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if actor_id is null or not public.is_account_active()
    or not exists (
      select 1 from public.partner_network_memberships m
      where m.user_id = actor_id and m.status = 'active'
    ) then
    raise exception 'Active HAMLET Partner Network access required.';
  end if;

  return query
  select r.id, r.reference, r.property_title, r.location_label,
         r.check_in, r.check_out, r.guest_count, r.status,
         s.availability_status, s.operator_note, r.created_at, r.updated_at
  from public.external_booking_requests r
  join public.external_booking_request_sources s on s.request_id = r.id
  join public.provider_partner_assignments a
    on a.provider = s.provider and a.partner_user_id = actor_id and a.active
  where s.provider = 'rayprop'
    and (s.assigned_partner_id = actor_id or s.assigned_partner_id is null)
  order by r.created_at desc;
end;
$$;

revoke all on function public.partner_list_rayprop_booking_requests() from public, anon;
grant execute on function public.partner_list_rayprop_booking_requests() to authenticated;

-- Provider may only report availability. This does not confirm a reservation or initiate payment.
create or replace function public.partner_respond_rayprop_booking_request(
  target_request_id uuid,
  requested_availability text,
  response_note text default null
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
  clean_note text := nullif(left(btrim(coalesce(response_note, '')), 500), '');
  event_label text;
begin
  if actor_id is null or not public.is_account_active()
    or not exists (
      select 1 from public.partner_network_memberships m
      where m.user_id = actor_id and m.status = 'active'
    ) then
    raise exception 'Active HAMLET Partner Network access required.';
  end if;
  if requested_availability not in ('available', 'unavailable') then
    raise exception 'Choose available or unavailable.';
  end if;

  select r.* into request_row
    from public.external_booking_requests r
    join public.external_booking_request_sources s on s.request_id = r.id
    join public.provider_partner_assignments a
      on a.provider = s.provider and a.partner_user_id = actor_id and a.active
    where r.id = target_request_id
      and s.provider = 'rayprop'
      and (s.assigned_partner_id = actor_id or s.assigned_partner_id is null)
    for update of r;

  if not found then
    raise exception 'Booking request not found or not assigned to this partner account.';
  end if;
  if request_row.status not in ('requested', 'checking') then
    raise exception 'This booking request is no longer awaiting provider confirmation.';
  end if;

  select * into source_row
    from public.external_booking_request_sources
    where request_id = target_request_id
    for update;

  select full_name into actor_name from public.profiles where id = actor_id;
  event_label := case when requested_availability = 'available'
    then 'RayProp confirmed availability'
    else 'RayProp marked the property unavailable'
  end;

  update public.external_booking_request_sources
    set assigned_partner_id = actor_id,
        availability_status = requested_availability,
        operator_note = clean_note,
        timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'at', now(),
          'label', event_label,
          'actor', coalesce(nullif(actor_name, ''), 'RayProp partner'),
          'detail', clean_note
        ))
    where request_id = target_request_id;

  update public.external_booking_requests
    set updated_at = now()
    where id = target_request_id;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'partner', 'rayprop_availability_' || requested_availability,
    request_row.reference,
    'RayProp provider response recorded. Property: ' || request_row.property_title
      || '; dates: ' || request_row.check_in::text || ' to ' || request_row.check_out::text
      || case when clean_note is null then '' else '; note: ' || clean_note end
  );
end;
$$;

revoke all on function public.partner_respond_rayprop_booking_request(uuid, text, text) from public, anon;
grant execute on function public.partner_respond_rayprop_booking_request(uuid, text, text) to authenticated;

-- Assign future requests automatically to the active RayProp partner account.
create or replace function public.assign_new_rayprop_request_to_partner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.external_booking_request_sources s
    set assigned_partner_id = a.partner_user_id
    from public.provider_partner_assignments a
    where s.request_id = new.request_id
      and s.provider = a.provider
      and a.provider = 'rayprop'
      and a.active;
  return new;
end;
$$;

revoke all on function public.assign_new_rayprop_request_to_partner() from public, anon, authenticated;
drop trigger if exists trg_assign_new_rayprop_request_to_partner on public.external_booking_request_sources;
create trigger trg_assign_new_rayprop_request_to_partner
after insert on public.external_booking_request_sources
for each row execute function public.assign_new_rayprop_request_to_partner();
