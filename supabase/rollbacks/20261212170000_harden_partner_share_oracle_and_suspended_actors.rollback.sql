-- Rollback for 20261212170000_harden_partner_share_oracle_and_suspended_actors.sql.
-- Restores the previous behaviour: callers use can_partner_share_property directly, the
-- public function runs the original logic, and the active-account checks are removed.
begin;

-- 1. Restore the original logic in the public function (copy of the helper body).
do $$
declare
  helper text := pg_get_functiondef('public.can_partner_share_property_internal(text,uuid)'::regprocedure);
  restored text;
begin
  restored := replace(helper, 'public.can_partner_share_property_internal(', 'public.can_partner_share_property(');
  restored := replace(restored, 'can_partner_share_property_internal(', 'can_partner_share_property(');
  restored := replace(restored, 'target_partner_id uuid)', 'target_partner_id uuid DEFAULT auth.uid())');
  execute restored;
end
$$;

-- 2. Repoint callers back.
do $$
declare
  fn text;
  def text;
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
    execute replace(def, 'public.can_partner_share_property_internal(', 'public.can_partner_share_property(');
  end loop;

  -- 3. Remove the active-account checks.
  def := pg_get_functiondef('public.transition_booking_issue(uuid,text,text,uuid,text,text)'::regprocedure);
  execute replace(def, E'\n  if not public.is_account_active() then\n    raise exception ''Your account is not active.'';\n  end if;\n', '');
  def := pg_get_functiondef('public.revoke_property_assignment(text,uuid,text)'::regprocedure);
  execute replace(def, E'  if not public.is_account_active() then\n    raise exception ''Your account is not active.'';\n  end if;\n\n', '');
end
$$;

drop function if exists public.can_partner_share_property_internal(text, uuid);

revoke all on function public.can_partner_share_property(text, uuid) from public, anon;
grant execute on function public.can_partner_share_property(text, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
