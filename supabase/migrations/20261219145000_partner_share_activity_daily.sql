-- Day-by-day share and visit counts for the signed-in partner, for the Performance chart.
-- Same access gate as get_my_marketing_performance: an active partner or admin, own events only.
create or replace function public.get_my_share_activity_daily(window_days integer default 30)
returns table (day date, shares bigint, visits bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  actor_status text;
  span integer := least(greatest(coalesce(window_days, 30), 1), 365);
begin
  if actor_id is null then
    raise exception 'Sign in to view marketing performance.';
  end if;

  select p.role, coalesce(p.account_status, 'active')
    into actor_role, actor_status
    from public.profiles p
    where p.id = actor_id;

  if actor_role not in ('partner', 'admin') or actor_status <> 'active' then
    raise exception 'Partner approval is required to access marketing analytics.';
  end if;

  return query
  with days as (
    select d::date as day
    from generate_series(
      (now() at time zone 'UTC')::date - (span - 1),
      (now() at time zone 'UTC')::date,
      interval '1 day'
    ) d
  ),
  counts as (
    select
      (e.created_at at time zone 'UTC')::date as day,
      count(*) filter (where e.event_type in ('whatsapp_handoff', 'link_copied', 'card_generated', 'qr_generated')) as shares,
      count(*) filter (where e.event_type = 'link_visited') as visits
    from public.property_share_events e
    where e.partner_id = actor_id
      and e.created_at >= ((now() at time zone 'UTC')::date - (span - 1))::timestamp at time zone 'UTC'
    group by 1
  )
  select days.day, coalesce(counts.shares, 0)::bigint, coalesce(counts.visits, 0)::bigint
  from days
  left join counts on counts.day = days.day
  order by days.day;
end;
$$;

revoke all on function public.get_my_share_activity_daily(integer) from public, anon;
grant execute on function public.get_my_share_activity_daily(integer) to authenticated, service_role;
