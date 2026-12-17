-- Dedicated RayProp booking notifications. This queue is separate from HAMLET's admin alert inbox.
-- One logical booking request produces exactly one row per delivery channel.
create table if not exists public.rayprop_booking_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.external_booking_requests(id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  delivery_status text not null default 'pending'
    check (delivery_status in ('pending', 'processing', 'sent', 'failed', 'blocked')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, channel)
);

create index if not exists rayprop_booking_outbox_claim_idx
  on public.rayprop_booking_notification_outbox (next_attempt_at, created_at)
  where delivery_status in ('pending', 'failed');

alter table public.rayprop_booking_notification_outbox enable row level security;
revoke all on public.rayprop_booking_notification_outbox from public, anon, authenticated;
grant all on public.rayprop_booking_notification_outbox to service_role;

create or replace function public.enqueue_rayprop_booking_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.rayprop_booking_notification_outbox (request_id, channel, delivery_status)
  values
    (new.id, 'email', 'pending'),
    (new.id, 'whatsapp', 'blocked')
  on conflict (request_id, channel) do nothing;
  return new;
end;
$$;

revoke all on function public.enqueue_rayprop_booking_notifications() from public, anon, authenticated;\n\ndrop trigger if exists trg_enqueue_rayprop_booking_notifications on public.external_booking_requests;
create trigger trg_enqueue_rayprop_booking_notifications
after insert on public.external_booking_requests
for each row execute function public.enqueue_rayprop_booking_notifications();

create or replace function public.claim_rayprop_booking_notifications(batch_limit integer default 20)
returns table (
  id uuid,
  request_id uuid,
  channel text,
  attempt_count integer,
  max_attempts integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if batch_limit is null or batch_limit < 1 or batch_limit > 50 then
    raise exception 'Batch limit must be between 1 and 50.';
  end if;
  return query
  with candidates as (
    select q.id
    from public.rayprop_booking_notification_outbox q
    where q.channel = 'email'
      and (
        q.delivery_status in ('pending', 'failed')
        or (q.delivery_status = 'processing' and q.claimed_at < now() - interval '10 minutes')
      )
      and q.attempt_count < q.max_attempts
      and q.next_attempt_at <= now()
    order by q.created_at
    for update skip locked
    limit batch_limit
  ), claimed as (
    update public.rayprop_booking_notification_outbox q
    set delivery_status = 'processing',
        attempt_count = q.attempt_count + 1,
        claimed_at = now(),
        updated_at = now()
    from candidates c
    where q.id = c.id
    returning q.id, q.request_id, q.channel, q.attempt_count, q.max_attempts
  )
  select * from claimed;
end;
$$;

revoke all on function public.claim_rayprop_booking_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_rayprop_booking_notifications(integer) to service_role;

create or replace function public.complete_rayprop_booking_notification(
  target_id uuid,
  next_status text,
  message_id text default null,
  error_detail text default null,
  retry_after_seconds integer default 300
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if next_status not in ('sent', 'failed', 'blocked') then
    raise exception 'Invalid notification completion status.';
  end if;
  update public.rayprop_booking_notification_outbox
  set delivery_status = next_status,
      provider_message_id = case when next_status = 'sent' then nullif(left(message_id, 180), '') else provider_message_id end,
      delivered_at = case when next_status = 'sent' then now() else delivered_at end,
      last_error = case when next_status = 'sent' then null else left(coalesce(error_detail, 'Delivery failed.'), 500) end,
      next_attempt_at = case when next_status = 'failed'
        then now() + make_interval(secs => greatest(60, least(coalesce(retry_after_seconds, 300), 86400)))
        else next_attempt_at end,
      updated_at = now()
  where id = target_id and delivery_status = 'processing';
  if not found then raise exception 'Notification is not currently processing.'; end if;
end;
$$;

revoke all on function public.complete_rayprop_booking_notification(uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.complete_rayprop_booking_notification(uuid, text, text, text, integer) to service_role;

create or replace function public.admin_list_rayprop_notification_status()
returns table (
  request_id uuid,
  reference text,
  email_status text,
  email_attempts integer,
  email_sent_at timestamptz,
  email_error text,
  whatsapp_status text,
  whatsapp_attempts integer,
  whatsapp_error text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Administrator access required.';
  end if;
  return query
  select r.id, r.reference,
    max(q.delivery_status) filter (where q.channel = 'email'),
    max(q.attempt_count) filter (where q.channel = 'email'),
    max(q.delivered_at) filter (where q.channel = 'email'),
    max(q.last_error) filter (where q.channel = 'email'),
    max(q.delivery_status) filter (where q.channel = 'whatsapp'),
    max(q.attempt_count) filter (where q.channel = 'whatsapp'),
    max(q.last_error) filter (where q.channel = 'whatsapp')
  from public.external_booking_requests r
  left join public.rayprop_booking_notification_outbox q on q.request_id = r.id
  group by r.id, r.reference;
end;
$$;

revoke all on function public.admin_list_rayprop_notification_status() from public, anon;
grant execute on function public.admin_list_rayprop_notification_status() to authenticated;
