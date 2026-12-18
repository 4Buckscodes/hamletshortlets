-- ROLLBACK for 20261218120000_harden_public_enquiry_and_share_visit_limits.sql.
-- NOT a migration. Reverses the three edits per function in place, so it is correct whether or
-- not the 20261212170000 helper repointing is applied. Grants are preserved.
begin;

do $patch$
declare
  def text;
  patched text;
begin
  def := pg_catalog.pg_get_functiondef('public.submit_property_enquiry(text,text,text,text,text,text,text)'::regprocedure);
  patched := def;

  if position($a$  if clean_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_email) > 254 then$a$ in patched) = 0 then
    if position($b$  if position('@' in clean_email) <= 1 or char_length(clean_email) > 254 then$b$ in patched) = 0 then
      raise exception 'Patch anchor 1 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  if clean_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_email) > 254 then$a$, $b$  if position('@' in clean_email) <= 1 or char_length(clean_email) > 254 then$b$);
  end if;

  if position($a$  -- Anonymous callers: cap per property so one noisy script cannot lock every visitor out of every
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
  end if;$a$ in patched) = 0 then
    if position($b$  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null and e.created_at > now() - interval '10 minutes'
  ) >= 60 then
    raise exception 'We are receiving a lot of enquiries right now. Please try again shortly.';
  end if;$b$ in patched) = 0 then
      raise exception 'Patch anchor 2 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  -- Anonymous callers: cap per property so one noisy script cannot lock every visitor out of every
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
  end if;$a$, $b$  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null and e.created_at > now() - interval '10 minutes'
  ) >= 60 then
    raise exception 'We are receiving a lot of enquiries right now. Please try again shortly.';
  end if;$b$);
  end if;

  if position($a$    -- A caller-chosen key is namespaced to this link so it cannot collide with another visitor's.
    enq_idem := case
      when nullif(btrim(coalesce(client_idempotency_key, '')), '') is null
        then 'enquiry:' || created_enquiry_id::text
      else 'enquiry:' || resolved_link_id::text || ':' || left(btrim(client_idempotency_key), 64)
    end;$a$ in patched) = 0 then
    if position($b$    enq_idem := coalesce(
      nullif(btrim(coalesce(client_idempotency_key, '')), ''),
      'enquiry:' || created_enquiry_id::text
    );$b$ in patched) = 0 then
      raise exception 'Patch anchor 3 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$    -- A caller-chosen key is namespaced to this link so it cannot collide with another visitor's.
    enq_idem := case
      when nullif(btrim(coalesce(client_idempotency_key, '')), '') is null
        then 'enquiry:' || created_enquiry_id::text
      else 'enquiry:' || resolved_link_id::text || ':' || left(btrim(client_idempotency_key), 64)
    end;$a$, $b$    enq_idem := coalesce(
      nullif(btrim(coalesce(client_idempotency_key, '')), ''),
      'enquiry:' || created_enquiry_id::text
    );$b$);
  end if;

  if patched is distinct from def then
    execute patched;
  end if;
end
$patch$;

do $patch$
declare
  def text;
  patched text;
begin
  def := pg_catalog.pg_get_functiondef('public.record_share_link_visit(text,text,text)'::regprocedure);
  patched := def;

  if position($a$  -- A caller-chosen key is namespaced to this link and session so it cannot collide with, and
  -- silence, another visitor's event.
  visit_idem := 'visit:' || link_row.id::text || ':' || clean_session || ':' ||
    coalesce(
      left(nullif(btrim(coalesce(client_idempotency_key, '')), ''), 64),
      to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
    );$a$ in patched) = 0 then
    if position($b$  visit_idem := coalesce(
    nullif(btrim(coalesce(client_idempotency_key, '')), ''),
    'visit:' || link_row.id::text || ':' || clean_session || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
  );$b$ in patched) = 0 then
      raise exception 'Patch anchor 1 for public.record_share_link_visit(text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  -- A caller-chosen key is namespaced to this link and session so it cannot collide with, and
  -- silence, another visitor's event.
  visit_idem := 'visit:' || link_row.id::text || ':' || clean_session || ':' ||
    coalesce(
      left(nullif(btrim(coalesce(client_idempotency_key, '')), ''), 64),
      to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
    );$a$, $b$  visit_idem := coalesce(
    nullif(btrim(coalesce(client_idempotency_key, '')), ''),
    'visit:' || link_row.id::text || ':' || clean_session || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
  );$b$);
  end if;

  if position($a$  -- Bound new-session creation per link so a public share link cannot be used to bloat the
  -- attribution tables or inflate a partner's visit counts. Returning visitors are unaffected.
  if not exists (
    select 1 from public.share_attribution_sessions s
    where s.session_key = clean_session and s.property_id = link_row.property_id
  ) and (
    select count(*) from public.share_attribution_sessions s
    where s.share_link_id = link_row.id and s.first_visited_at > now() - interval '1 hour'
  ) >= 500 then
    return jsonb_build_object('valid', false, 'reason', 'rate_limited');
  end if;

  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$a$ in patched) = 0 then
    if position($b$  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$b$ in patched) = 0 then
      raise exception 'Patch anchor 2 for public.record_share_link_visit(text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  -- Bound new-session creation per link so a public share link cannot be used to bloat the
  -- attribution tables or inflate a partner's visit counts. Returning visitors are unaffected.
  if not exists (
    select 1 from public.share_attribution_sessions s
    where s.session_key = clean_session and s.property_id = link_row.property_id
  ) and (
    select count(*) from public.share_attribution_sessions s
    where s.share_link_id = link_row.id and s.first_visited_at > now() - interval '1 hour'
  ) >= 500 then
    return jsonb_build_object('valid', false, 'reason', 'rate_limited');
  end if;

  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$a$, $b$  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$b$);
  end if;

  if patched is distinct from def then
    execute patched;
  end if;
end
$patch$;

commit;
