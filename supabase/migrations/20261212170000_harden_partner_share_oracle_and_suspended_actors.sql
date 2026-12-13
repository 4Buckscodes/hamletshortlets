-- HAMLET security hardening (audit findings H-01, H-02).
--
-- H-01  can_partner_share_property(text, uuid) was callable by any signed-in user for ANY
--       partner id, so it acted as an oracle revealing whether another account is an active
--       partner/admin and whether a listing is shareable by them.
--       Fix: the original logic moves to a private helper that API roles cannot execute;
--       the public function keeps its signature and grants but only answers about the caller
--       (admins and trusted server contexts may ask about anyone). Every SECURITY DEFINER
--       caller (public enquiry, share links, deal terms, attribution, listing) is repointed
--       to the private helper so behaviour for those flows is unchanged.
-- H-02  transition_booking_issue and revoke_property_assignment did not check that the actor's
--       account is active, so suspended admins/partners kept acting.
-- (transition_booking was reviewed and needs no change: has_role()/can_manage_property()
--  already require an active account; a regression test pins that behaviour.)
--
-- Additive and idempotent. Rollback: supabase/rollbacks/20261212170000_*.rollback.sql.

begin;

-- 1. Private helper: exact current logic of can_partner_share_property, not API-callable.
create or replace function public.can_partner_share_property_internal(
  target_property_id text,
  target_partner_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  prop_status text;
  prop_allow_sharing boolean;
  partner_role text;
  partner_status text;
  has_active_membership boolean := false;
  has_active_access boolean := false;
  has_revoked_access boolean := false;
begin
  if target_partner_id is null or target_property_id is null then
    return false;
  end if;

  select p.role, coalesce(p.account_status, 'active')
    into partner_role, partner_status
    from public.profiles p
    where p.id = target_partner_id;

  if not found or partner_status <> 'active' then
    return false;
  end if;

  select exists (
    select 1
    from public.partner_network_memberships m
    where m.user_id = target_partner_id
      and m.status = 'active'
  ) into has_active_membership;

  if partner_role not in ('partner', 'admin') and not has_active_membership then
    return false;
  end if;

  select pr.status, coalesce(pr.allow_partner_sharing, true)
    into prop_status, prop_allow_sharing
    from public.properties pr
    where pr.id = target_property_id;

  if not found or prop_status <> 'approved' then
    return false;
  end if;

  select
    bool_or(pa.status = 'active'),
    bool_or(pa.status = 'revoked')
  into has_active_access, has_revoked_access
  from public.property_access pa
  where pa.property_id = target_property_id
    and pa.user_id = target_partner_id;

  if coalesce(has_revoked_access, false) and not coalesce(has_active_access, false) then
    return false;
  end if;

  if partner_role = 'admin' or coalesce(has_active_access, false) then
    return true;
  end if;

  return prop_allow_sharing;
end;
$function$;

revoke all on function public.can_partner_share_property_internal(text, uuid) from public, anon, authenticated;
grant execute on function public.can_partner_share_property_internal(text, uuid) to service_role;

-- 2. Repoint SECURITY DEFINER callers at the helper (programmatic, so no body is retyped).
do $$
declare
  fn text;
  def text;
  patched text;
  patched_count integer := 0;
begin
  foreach fn in array array[
    'public.resolve_share_attribution_before_booking()',
    'public.submit_property_enquiry(text,text,text,text,text,text,text)',
    'public.get_or_create_partner_share_link(text)',
    'public.get_partner_property_deal_terms(text,uuid)',
    'public.record_share_link_visit(text,text,text)',
    'public.list_partner_shareable_properties()'
  ] loop
    def := pg_get_functiondef(fn::regprocedure);
    patched := replace(def, 'public.can_partner_share_property(', 'public.can_partner_share_property_internal(');
    if patched = def then
      if position('public.can_partner_share_property_internal(' in def) = 0 then
        raise exception 'Expected % to reference can_partner_share_property', fn;
      end if;
      continue; -- already repointed (re-run)
    end if;
    execute patched;
    patched_count := patched_count + 1;
  end loop;
  raise notice 'repointed % caller(s)', patched_count;
end
$$;

-- 3. Public function: same signature and grants, caller-scoped answer.
create or replace function public.can_partner_share_property(
  target_property_id text,
  target_partner_id uuid default auth.uid()
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  caller_jwt_role text := coalesce((select auth.role()), '');
begin
  -- A signed-in user may only ask about themselves; admins and trusted server contexts
  -- (service_role / direct database sessions carry no user id) may ask about anyone.
  if actor_id is not null
     and caller_jwt_role <> 'service_role'
     and actor_id is distinct from target_partner_id
     and not public.has_role('admin') then
    return false;
  end if;

  return public.can_partner_share_property_internal(target_property_id, target_partner_id);
end;
$function$;

revoke all on function public.can_partner_share_property(text, uuid) from public, anon;
grant execute on function public.can_partner_share_property(text, uuid) to authenticated, service_role;

-- 4. Suspended actors: patch the three workflow functions in place, failing loudly if the
--    expected anchor is missing, and staying idempotent on re-run.
do $$
declare
  def text;
  patched text;
begin
  -- transition_booking_issue
  def := pg_get_functiondef('public.transition_booking_issue(uuid,text,text,uuid,text,text)'::regprocedure);
  if position('Your account is not active' in def) = 0 then
    patched := replace(def,
      E'    raise exception ''A valid HAMLET profile is required.'';\n  end if;\n',
      E'    raise exception ''A valid HAMLET profile is required.'';\n  end if;\n\n  if not public.is_account_active() then\n    raise exception ''Your account is not active.'';\n  end if;\n');
    if patched = def then
      raise exception 'transition_booking_issue anchor not found';
    end if;
    execute patched;
  end if;

  -- revoke_property_assignment
  def := pg_get_functiondef('public.revoke_property_assignment(text,uuid,text)'::regprocedure);
  if position('Your account is not active' in def) = 0 then
    patched := replace(def,
      E'  if actor_role <> ''admin'' and actor_id <> target_partner_id then',
      E'  if not public.is_account_active() then\n    raise exception ''Your account is not active.'';\n  end if;\n\n  if actor_role <> ''admin'' and actor_id <> target_partner_id then');
    if patched = def then
      raise exception 'revoke_property_assignment anchor not found';
    end if;
    execute patched;
  end if;
end
$$;

notify pgrst, 'reload schema';

commit;
