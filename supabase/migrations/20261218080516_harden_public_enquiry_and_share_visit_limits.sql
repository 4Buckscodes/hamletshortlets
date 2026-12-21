-- Brings the repository in line with production, where this migration was applied directly
-- (history version 20261218080516). The share-link visit half of the original change is already
-- carried by 20261219130000_share_link_visit_new_session_throttle.sql; this file carries the
-- enquiry half, captured from the live function definition:
--   * stricter email shape check;
--   * anonymous callers capped per property (20 / 10 min) plus a site-wide backstop (300 / 10 min);
--   * caller-chosen idempotency keys namespaced to the share link.
create or replace function public.submit_property_enquiry(
  target_property_id text,
  sender_name text,
  sender_email text,
  enquiry_message text,
  visitor_session_key text default null,
  incoming_share_token text default null,
  client_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  clean_name text := btrim(coalesce(sender_name, ''));
  clean_email text := lower(btrim(coalesce(sender_email, '')));
  clean_msg text := btrim(coalesce(enquiry_message, ''));
  clean_session text := btrim(coalesce(visitor_session_key, ''));
  clean_token text := lower(btrim(coalesce(incoming_share_token, '')));
  resolved_link_id uuid := null;
  resolved_partner_id uuid := null;
  sess_row public.share_attribution_sessions%rowtype;
  link_row public.partner_share_links%rowtype;
  created_enquiry_id uuid;
  enq_idem text;
begin
  if not exists (
    select 1 from public.properties p
    where p.id = target_property_id and p.status = 'approved'
  ) then
    raise exception 'This stay is not currently available for enquiries.';
  end if;

  if char_length(clean_name) < 2 or char_length(clean_name) > 120 then
    raise exception 'Enter your name (2–120 characters).';
  end if;

  if clean_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_email) > 254 then
    raise exception 'Enter a valid email address.';
  end if;

  if char_length(clean_msg) < 10 or char_length(clean_msg) > 1500 then
    raise exception 'Enter a question between 10 and 1,500 characters.';
  end if;

  if (
    select count(*) from public.property_enquiries e
    where e.guest_email = clean_email and e.created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'You have sent several enquiries already. Please try again in an hour.';
  end if;

  -- Anonymous callers: cap per property so one noisy script cannot lock every visitor out of every
  -- stay, plus a much higher site-wide ceiling as a backstop.
  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null
      and e.property_id = target_property_id
      and e.created_at > now() - interval '10 minutes'
  ) >= 20 then
    raise exception 'We are receiving a lot of enquiries for this stay right now. Please try again shortly.';
  end if;

  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null and e.created_at > now() - interval '10 minutes'
  ) >= 300 then
    raise exception 'We are receiving a lot of enquiries right now. Please try again shortly.';
  end if;

  if actor_id is not null then
    select * into sess_row
      from public.share_attribution_sessions s
      where s.guest_user_id = actor_id
        and s.property_id = target_property_id
        and s.partner_id <> actor_id
        and s.status in ('active', 'converted')
        and s.expires_at > now()
      order by s.first_visited_at asc
      limit 1;
  end if;

  if sess_row.id is null and char_length(clean_session) between 12 and 128 then
    select * into sess_row
      from public.share_attribution_sessions s
      where s.session_key = clean_session
        and s.property_id = target_property_id
        and (actor_id is null or s.partner_id <> actor_id)
        and s.status in ('active', 'converted')
        and s.expires_at > now()
      order by s.first_visited_at asc
      limit 1;
  end if;

  if sess_row.id is not null then
    select * into link_row
      from public.partner_share_links psl
      where psl.id = sess_row.share_link_id
        and psl.status = 'active'
        and (psl.expires_at is null or psl.expires_at > now())
        and public.can_partner_share_property_internal(target_property_id, psl.partner_id);
    if found then
      resolved_link_id := link_row.id;
      resolved_partner_id := link_row.partner_id;
    end if;
  elsif clean_token ~ '^hsl_[a-z0-9]{16,64}$' then
    select * into link_row
      from public.partner_share_links psl
      where psl.share_token = clean_token
        and psl.property_id = target_property_id
        and psl.status = 'active'
        and (psl.expires_at is null or psl.expires_at > now())
        and (actor_id is null or psl.partner_id <> actor_id)
        and public.can_partner_share_property_internal(target_property_id, psl.partner_id);
    if found then
      resolved_link_id := link_row.id;
      resolved_partner_id := link_row.partner_id;
    end if;
  end if;

  insert into public.property_enquiries (
    property_id, guest_user_id, guest_name, guest_email, message, share_link_id, share_partner_id
  ) values (
    target_property_id, actor_id, clean_name, clean_email, clean_msg, resolved_link_id, resolved_partner_id
  ) returning id into created_enquiry_id;

  if resolved_link_id is not null and resolved_partner_id is not null then
    -- A caller-chosen key is namespaced to this link so it cannot collide with another visitor's.
    enq_idem := case
      when nullif(btrim(coalesce(client_idempotency_key, '')), '') is null
        then 'enquiry:' || created_enquiry_id::text
      else 'enquiry:' || resolved_link_id::text || ':' || left(btrim(client_idempotency_key), 64)
    end;
    insert into public.property_share_events (
      share_link_id, property_id, partner_id, event_type, session_key, enquiry_id, idempotency_key
    ) values (
      resolved_link_id, target_property_id, resolved_partner_id, 'enquiry_submitted',
      nullif(clean_session, ''), created_enquiry_id, enq_idem
    ) on conflict (idempotency_key) do nothing;
  end if;

  return jsonb_build_object('enquiry_id', created_enquiry_id, 'status', 'open');
end;
$function$;

revoke execute on function public.submit_property_enquiry(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_property_enquiry(text, text, text, text, text, text, text) to anon, authenticated, service_role;
