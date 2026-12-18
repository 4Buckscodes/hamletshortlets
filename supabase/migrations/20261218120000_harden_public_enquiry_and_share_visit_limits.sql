-- Harden the anonymous enquiry and share-visit RPCs against abuse (found in the 2026-12-18
-- review of anon-callable SECURITY DEFINER functions).
--
-- submit_property_enquiry
--   * real email-shape check (previously only required an '@')
--   * the 60 / 10 min anonymous cap was site-wide, so one script could lock every visitor out;
--     it is now 20 / 10 min per property, with a 300 / 10 min site-wide backstop
--   * a caller-chosen idempotency key is namespaced to the share link
-- record_share_link_visit
--   * at most 500 NEW attribution sessions per share link per hour (returning visitors unaffected)
--   * a caller-chosen idempotency key is namespaced to link + session
--
-- The live definitions are patched in place (not replaced), the same way the 20261212170000
-- migration patches its callers. That keeps this correct whether or not that migration
-- (which repoints these functions at can_partner_share_property_internal) has been applied:
-- production did not have it on 2026-12-18. Each anchor must be present or the migration fails
-- loudly; re-running is a no-op. create or replace keeps the owner and grants.
-- Rollback: supabase/rollbacks/20261218120000_harden_public_enquiry_and_share_visit_limits.rollback.sql
-- resolve_referral_code is not changed here: it needs request-level rate limiting at the edge.

begin;

do $patch$
declare
  def text;
  patched text;
begin
  def := pg_catalog.pg_get_functiondef('public.submit_property_enquiry(text,text,text,text,text,text,text)'::regprocedure);
  patched := def;

  if position($a$  if position('@' in clean_email) <= 1 or char_length(clean_email) > 254 then$a$ in patched) = 0 then
    if position($b$  if clean_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_email) > 254 then$b$ in patched) = 0 then
      raise exception 'Patch anchor 1 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  if position('@' in clean_email) <= 1 or char_length(clean_email) > 254 then$a$, $b$  if clean_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(clean_email) > 254 then$b$);
  end if;

  if position($a$  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null and e.created_at > now() - interval '10 minutes'
  ) >= 60 then
    raise exception 'We are receiving a lot of enquiries right now. Please try again shortly.';
  end if;$a$ in patched) = 0 then
    if position($b$  -- Anonymous callers: cap per property so one noisy script cannot lock every visitor out of every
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
  end if;$b$ in patched) = 0 then
      raise exception 'Patch anchor 2 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  if actor_id is null and (
    select count(*) from public.property_enquiries e
    where e.guest_user_id is null and e.created_at > now() - interval '10 minutes'
  ) >= 60 then
    raise exception 'We are receiving a lot of enquiries right now. Please try again shortly.';
  end if;$a$, $b$  -- Anonymous callers: cap per property so one noisy script cannot lock every visitor out of every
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
  end if;$b$);
  end if;

  if position($a$    enq_idem := coalesce(
      nullif(btrim(coalesce(client_idempotency_key, '')), ''),
      'enquiry:' || created_enquiry_id::text
    );$a$ in patched) = 0 then
    if position($b$    -- A caller-chosen key is namespaced to this link so it cannot collide with another visitor's.
    enq_idem := case
      when nullif(btrim(coalesce(client_idempotency_key, '')), '') is null
        then 'enquiry:' || created_enquiry_id::text
      else 'enquiry:' || resolved_link_id::text || ':' || left(btrim(client_idempotency_key), 64)
    end;$b$ in patched) = 0 then
      raise exception 'Patch anchor 3 for public.submit_property_enquiry(text,text,text,text,text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$    enq_idem := coalesce(
      nullif(btrim(coalesce(client_idempotency_key, '')), ''),
      'enquiry:' || created_enquiry_id::text
    );$a$, $b$    -- A caller-chosen key is namespaced to this link so it cannot collide with another visitor's.
    enq_idem := case
      when nullif(btrim(coalesce(client_idempotency_key, '')), '') is null
        then 'enquiry:' || created_enquiry_id::text
      else 'enquiry:' || resolved_link_id::text || ':' || left(btrim(client_idempotency_key), 64)
    end;$b$);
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

  if position($a$  visit_idem := coalesce(
    nullif(btrim(coalesce(client_idempotency_key, '')), ''),
    'visit:' || link_row.id::text || ':' || clean_session || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
  );$a$ in patched) = 0 then
    if position($b$  -- A caller-chosen key is namespaced to this link and session so it cannot collide with, and
  -- silence, another visitor's event.
  visit_idem := 'visit:' || link_row.id::text || ':' || clean_session || ':' ||
    coalesce(
      left(nullif(btrim(coalesce(client_idempotency_key, '')), ''), 64),
      to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
    );$b$ in patched) = 0 then
      raise exception 'Patch anchor 1 for public.record_share_link_visit(text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  visit_idem := coalesce(
    nullif(btrim(coalesce(client_idempotency_key, '')), ''),
    'visit:' || link_row.id::text || ':' || clean_session || ':' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
  );$a$, $b$  -- A caller-chosen key is namespaced to this link and session so it cannot collide with, and
  -- silence, another visitor's event.
  visit_idem := 'visit:' || link_row.id::text || ':' || clean_session || ':' ||
    coalesce(
      left(nullif(btrim(coalesce(client_idempotency_key, '')), ''), 64),
      to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24')
    );$b$);
  end if;

  if position($a$  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$a$ in patched) = 0 then
    if position($b$  -- Bound new-session creation per link so a public share link cannot be used to bloat the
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

  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$b$ in patched) = 0 then
      raise exception 'Patch anchor 2 for public.record_share_link_visit(text,text,text) not found; reconcile the live definition first.';
    end if;
  else
    patched := replace(patched, $a$  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$a$, $b$  -- Bound new-session creation per link so a public share link cannot be used to bloat the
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

  -- Deduplicated visit event (1 visit per link + visitor session per UTC hour unless custom key passed)$b$);
  end if;

  if patched is distinct from def then
    execute patched;
  end if;
end
$patch$;

commit;
