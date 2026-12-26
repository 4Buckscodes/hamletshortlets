-- Boardroom: messages visitors send to the HAMLET team through Horatio, worked on at /admin/boardroom.
--
-- Additive only: one new table and three functions. No existing table, row or function changes.
--   * Visitors (signed in or not) can add a message through submit_team_message and nothing else. They
--     cannot read messages back.
--   * Only active administrators can read messages, and they write through audited functions.
--   * No message text or contact detail goes into the notification, its email, or the audit log.
--   * Nothing here sends data to an outside assistant. A person copies a cleaned version by hand.
--
-- RELEASE ORDER: this migration, then the website. Before the migration the site's form falls back to WhatsApp.
-- ROLLBACK: supabase/rollbacks/20261226140000_team_messages_boardroom.rollback.sql
begin;

create table public.team_messages (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  request_key uuid unique,
  sender_user_id uuid references public.profiles (id) on delete set null,
  sender_name text not null check (char_length(sender_name) between 2 and 120),
  reply_kind text not null check (reply_kind in ('email', 'phone', 'erased')),
  reply_contact text not null check (char_length(reply_contact) <= 254),
  message text not null check (char_length(message) between 1 and 1500),
  urgent boolean not null default false,
  status text not null default 'new' check (status in ('new', 'drafting', 'answered', 'closed')),
  assigned_muse text not null default 'guest_care'
    check (assigned_muse in ('host_finder', 'storyteller', 'guest_care', 'checker')),
  draft_reply text not null default '' check (char_length(draft_reply) <= 4000),
  team_note text not null default '' check (char_length(team_note) <= 2000),
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index team_messages_queue_idx on public.team_messages (status, urgent desc, created_at);
create index team_messages_created_idx on public.team_messages (created_at desc);
create index team_messages_contact_idx on public.team_messages (reply_contact, created_at desc);
create index team_messages_sender_idx on public.team_messages (sender_user_id) where sender_user_id is not null;

alter table public.team_messages enable row level security;
revoke all on public.team_messages from public, anon, authenticated;
grant select on public.team_messages to authenticated;
grant all on public.team_messages to service_role;

create policy "Active admins read team messages"
  on public.team_messages for select to authenticated
  using ((select public.has_role('admin')) and (select public.is_account_active()));

create function public.submit_team_message(
  sender_name text,
  reply_contact text,
  message_text text,
  is_urgent boolean default false,
  client_request_key uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  clean_name text := btrim(coalesce(sender_name, ''));
  clean_contact text := lower(btrim(coalesce(reply_contact, '')));
  clean_message text := btrim(coalesce(message_text, ''));
  urgent_flag boolean := coalesce(is_urgent, false);
  kind text;
  new_reference text;
  new_id uuid;
begin
  if char_length(clean_name) not between 2 and 120 then
    raise exception 'Enter your name (2–120 characters).';
  end if;

  if position('@' in clean_contact) > 0 then
    kind := 'email';
    if clean_contact !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_contact) > 254 then
      raise exception 'Enter a valid email address or phone number.';
    end if;
  else
    kind := 'phone';
    clean_contact := regexp_replace(clean_contact, '[\s().-]', '', 'g');
    if clean_contact !~ '^\+?[0-9]{10,15}$' then
      raise exception 'Enter a valid email address or phone number.';
    end if;
  end if;

  if char_length(clean_message) not between 10 and 1500 then
    raise exception 'Enter a message between 10 and 1,500 characters.';
  end if;

  -- One at a time, so the limits below hold when many requests arrive together.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('team_messages', 0));

  -- A phone on a weak connection may retry. The same key never creates a second message.
  if client_request_key is not null
     and exists (select 1 from public.team_messages m where m.request_key = client_request_key) then
    return jsonb_build_object('status', 'received');
  end if;

  if (select count(*) from public.team_messages m
        where m.created_at > now() - interval '1 hour'
          and (m.reply_contact = clean_contact or (actor_id is not null and m.sender_user_id = actor_id))) >= 5 then
    raise exception 'You have sent several messages already. Please try again in an hour, or use WhatsApp.';
  end if;

  if actor_id is null
     and (select count(*) from public.team_messages m
            where m.sender_user_id is null and m.created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'We are receiving a lot of messages right now. Please use WhatsApp, or try again shortly.';
  end if;

  new_reference := 'HML-MSG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.team_messages (
    reference, request_key, sender_user_id, sender_name, reply_kind, reply_contact, message, urgent
  ) values (
    new_reference, client_request_key, actor_id, clean_name, kind, clean_contact, clean_message, urgent_flag
  ) returning id into new_id;

  -- Tell the team, at most once every 5 minutes (once a minute if urgent), so spam cannot flood the inbox.
  if not exists (
    select 1 from public.admin_notifications n
    where n.event_type = case when urgent_flag then 'team_message_urgent' else 'team_message_received' end
      and n.created_at > now() - case when urgent_flag then interval '1 minute' else interval '5 minutes' end
  ) then
    insert into public.admin_notifications (event_type, title, message, target_type, target_id)
    values (
      case when urgent_flag then 'team_message_urgent' else 'team_message_received' end,
      case when urgent_flag then 'Urgent message in the Boardroom' else 'New message in the Boardroom' end,
      'Message ' || new_reference || ' is waiting. Open Admin, then Boardroom, to read and answer it.',
      'team_message', new_id::text
    );
  end if;

  return jsonb_build_object('status', 'received', 'reference', new_reference);
end;
$function$;

create function public.admin_update_team_message(
  target_message_id uuid,
  next_status text,
  next_muse text,
  next_draft text,
  next_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  row_before public.team_messages%rowtype;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can work on team messages.';
  end if;
  if next_status is null or next_status not in ('new', 'drafting', 'answered', 'closed') then
    raise exception 'Choose a valid message status.';
  end if;

  select * into row_before from public.team_messages m where m.id = target_message_id for update;
  if not found then
    raise exception 'Message not found.';
  end if;

  update public.team_messages m
    set status = next_status,
        assigned_muse = coalesce(next_muse, m.assigned_muse),
        draft_reply = coalesce(next_draft, m.draft_reply),
        team_note = coalesce(next_note, m.team_note),
        answered_at = case when next_status = 'answered' then coalesce(m.answered_at, now()) else m.answered_at end,
        updated_at = now()
    where m.id = target_message_id;

  if row_before.status is distinct from next_status then
    insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (actor_id, 'admin', 'team_message_status_changed', row_before.reference,
            row_before.status || ' to ' || next_status);
  end if;
end;
$function$;

-- For privacy requests: keeps the record that a message existed, removes who sent it and what it said.
create function public.admin_erase_team_message(target_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  message_reference text;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can erase team messages.';
  end if;

  update public.team_messages m
    set sender_name = 'Erased', reply_kind = 'erased', reply_contact = '', message = 'Erased at request.',
        sender_user_id = null, draft_reply = '', team_note = '', status = 'closed', updated_at = now()
    where m.id = target_message_id
    returning m.reference into message_reference;
  if message_reference is null then
    raise exception 'Message not found.';
  end if;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (actor_id, 'admin', 'team_message_erased', message_reference, 'Personal details and text removed.');
end;
$function$;

revoke all on function public.submit_team_message(text, text, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.admin_update_team_message(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_erase_team_message(uuid) from public, anon, authenticated;
grant execute on function public.submit_team_message(text, text, text, boolean, uuid) to anon, authenticated, service_role;
grant execute on function public.admin_update_team_message(uuid, text, text, text, text) to authenticated, service_role;
grant execute on function public.admin_erase_team_message(uuid) to authenticated, service_role;

commit;
