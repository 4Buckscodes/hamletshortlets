-- Restrict cross-account status probing and global booking-expiry mutations.
-- This keeps existing authenticated RPC call sites compatible: non-admin clients receive
-- zero from the opportunistic expiry call, while active admins retain the manual console action
-- and service_role retains the scheduled/system operation.

begin;

create or replace function public.expire_overdue_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  caller_jwt_role text := coalesce((select auth.role()), '');
  actor_role text;
  expired_count integer := 0;
begin
  if caller_jwt_role <> 'service_role' then
    if actor_id is null then
      raise exception 'Sign in to process booking expiry.';
    end if;

    select role into actor_role
      from public.profiles
      where id = actor_id;

    if actor_role is distinct from 'admin' or not public.is_account_active() then
      -- Guest/partner clients call this opportunistically during hydration.
      -- They must not be able to expire every user's payment holds.
      return 0;
    end if;
  end if;

  with expired as (
    update public.bookings
      set status = 'expired',
          timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
            'at', now(),
            'label', 'Payment deadline expired — booking expired',
            'actor', 'HAMLET system',
            'detail', 'Availability released after the payment deadline.'
          ))
      where status = 'awaiting_payment'
        and payment_deadline is not null
        and payment_deadline + public.booking_payment_grace() <= now()
      returning reference, guest_id
  ),
  logged as (
    insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
      select coalesce(actor_id, expired.guest_id), 'system', 'booking_expired', expired.reference,
        'Payment deadline elapsed; booking expired and availability released.'
      from expired
      returning 1
  )
  select count(*) into expired_count from logged;

  return coalesce(expired_count, 0);
end;
$function$;

revoke all on function public.expire_overdue_bookings() from public, anon;
grant execute on function public.expire_overdue_bookings() to authenticated, service_role;

create or replace function public.is_partner_payout_verified(target_user_id uuid)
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
  if target_user_id is null then
    return false;
  end if;

  -- Partners may inspect only their own payout eligibility. Admin workflows and trusted
  -- server-side settlement jobs may check another beneficiary.
  if caller_jwt_role <> 'service_role'
     and target_user_id <> actor_id
     and not public.has_role('admin') then
    return false;
  end if;

  return exists (
    select 1
    from public.profiles p
    where p.id = target_user_id
      and p.account_status = 'active'
      and (
        p.role = 'admin'
        or exists (
          select 1
          from public.partner_applications a
          where a.applicant_id = p.id
            and a.status = 'approved'
        )
      )
  );
end;
$function$;

revoke all on function public.is_partner_payout_verified(uuid) from public, anon;
grant execute on function public.is_partner_payout_verified(uuid) to authenticated, service_role;

commit;
