-- HAMLET hybrid commercial model: owner-defined agent deal offers.
-- This migration introduces the offer/acceptance workflow. The following
-- 20261130143000 migration attaches accepted offers to new booking snapshots
-- and the existing payment ledger. Existing bookings retain their stored terms.

create table if not exists public.owner_agent_deal_offers (
  id uuid primary key default gen_random_uuid(),
  property_id text not null references public.properties(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  target_agent_id uuid references public.profiles(id),
  commission_type text not null check (commission_type in ('percentage', 'fixed')),
  commission_rate_bps integer,
  fixed_amount_ngn integer,
  status text not null default 'open'
    check (status in ('open', 'accepted', 'withdrawn', 'expired')),
  terms_note text not null default '',
  expires_at timestamptz,
  accepted_by uuid references public.profiles(id),
  accepted_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint owner_agent_deal_offer_terms_valid check (
    (commission_type = 'percentage'
      and commission_rate_bps is not null
      and commission_rate_bps between 1 and 10000
      and fixed_amount_ngn is null)
    or
    (commission_type = 'fixed'
      and fixed_amount_ngn is not null
      and fixed_amount_ngn > 0
      and commission_rate_bps is null)
  ),
  constraint owner_agent_deal_offer_acceptance_consistent check (
    (status = 'accepted' and accepted_by is not null and accepted_at is not null)
    or status <> 'accepted'
  )
);

create index if not exists owner_agent_deal_offers_property_status_idx
  on public.owner_agent_deal_offers(property_id, status, created_at desc);
create index if not exists owner_agent_deal_offers_agent_status_idx
  on public.owner_agent_deal_offers(target_agent_id, status, created_at desc);

alter table public.owner_agent_deal_offers enable row level security;

revoke all on public.owner_agent_deal_offers from anon, authenticated;
grant select, insert, update on public.owner_agent_deal_offers to authenticated;

drop policy if exists owner_agent_deal_offers_read on public.owner_agent_deal_offers;
create policy owner_agent_deal_offers_read
  on public.owner_agent_deal_offers
  for select to authenticated
  using (
    public.can_manage_property(property_id)
    or (
      status = 'open'
      and (target_agent_id is null or target_agent_id = (select auth.uid()))
      and public.is_account_active()
      and (
        public.has_role('partner')
        or exists (
          select 1 from public.partner_network_memberships m
          where m.user_id = (select auth.uid()) and m.status = 'active'
        )
      )
    )
    or accepted_by = (select auth.uid())
  );

drop policy if exists owner_agent_deal_offers_insert on public.owner_agent_deal_offers;
create policy owner_agent_deal_offers_insert
  on public.owner_agent_deal_offers
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_account_active()
    and public.can_manage_property(property_id)
    and status = 'open'
    and accepted_by is null
    and accepted_at is null
    and (expires_at is null or expires_at > now())
    and length(terms_note) <= 1000
    and (
      target_agent_id is null
      or exists (
        select 1 from public.profiles p
        where p.id = target_agent_id
          and p.account_status = 'active'
          and (
            p.role in ('partner', 'admin')
            or exists (
              select 1 from public.partner_network_memberships m
              where m.user_id = p.id and m.status = 'active'
            )
          )
      )
    )
  );

drop policy if exists owner_agent_deal_offers_update on public.owner_agent_deal_offers;
create policy owner_agent_deal_offers_update
  on public.owner_agent_deal_offers
  for update to authenticated
  using (public.can_manage_property(property_id))
  with check (
    created_by = (select auth.uid())
    and public.can_manage_property(property_id)
    and status in ('open', 'withdrawn')
    and accepted_by is null
    and accepted_at is null
  );

create or replace function public.accept_owner_agent_deal_offer(target_offer_id uuid)
returns public.owner_agent_deal_offers
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  actor_status text;
  offer_row public.owner_agent_deal_offers%rowtype;
begin
  if actor_id is null then
    raise exception 'Sign in to accept an owner deal.';
  end if;

  select role, account_status into actor_role, actor_status
  from public.profiles where id = actor_id;

  if actor_status is distinct from 'active'
    or not (
      actor_role = 'partner'
      or exists (
        select 1 from public.partner_network_memberships m
        where m.user_id = actor_id and m.status = 'active'
      )
    ) then
    raise exception 'An active HAMLET partner account is required to accept this deal.';
  end if;

  select * into offer_row
  from public.owner_agent_deal_offers
  where id = target_offer_id
  for update;

  if not found then
    raise exception 'Deal offer not found.';
  end if;
  if offer_row.status <> 'open' then
    raise exception 'This deal offer is no longer open.';
  end if;
  if offer_row.expires_at is not null and offer_row.expires_at <= now() then
    update public.owner_agent_deal_offers
      set status = 'expired', updated_at = now()
      where id = offer_row.id;
    raise exception 'This deal offer has expired.';
  end if;
  if offer_row.target_agent_id is not null and offer_row.target_agent_id <> actor_id then
    raise exception 'This deal offer is addressed to another partner.';
  end if;
  if not public.is_account_active() then
    raise exception 'Your HAMLET account is not active.';
  end if;

  update public.owner_agent_deal_offers
    set status = 'accepted',
        accepted_by = actor_id,
        accepted_at = now(),
        updated_at = now()
    where id = offer_row.id
    returning * into offer_row;

  insert into public.admin_audit_log(actor_id, actor_role, action, target, detail)
  values (
    actor_id,
    actor_role,
    'owner_agent_deal_accepted',
    offer_row.id::text,
    'Accepted owner-defined agent deal for property ' || offer_row.property_id
  );

  return offer_row;
end;
$function$;

revoke all on function public.accept_owner_agent_deal_offer(uuid) from public, anon;
grant execute on function public.accept_owner_agent_deal_offer(uuid) to authenticated;

comment on table public.owner_agent_deal_offers is
  'Owner-defined agent commission offers. Acceptance is recorded here and eligible new bookings snapshot the accepted terms through the follow-on hybrid booking migration.';
