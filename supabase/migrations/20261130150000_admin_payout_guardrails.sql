-- Admin payout guardrails: only earning/owner-settlement ledger rows can be paid.
-- Approval and payment require a completed stay. Reversals remain available for
-- unpaid payable rows when a booking exits or an allocation is found to be invalid.

create or replace function public.update_payout_status(
  target_entry_id uuid,
  next_payout_status text,
  payout_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  entry_row public.booking_payment_records%rowtype;
  clean_note text := nullif(btrim(coalesce(payout_note, '')), '');
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can update payout statuses.';
  end if;

  if next_payout_status not in ('pending', 'approved', 'paid', 'reversed', 'withheld') then
    raise exception 'Unsupported payout status %.', next_payout_status;
  end if;

  select * into entry_row
    from public.booking_payment_records
    where id = target_entry_id
    for update;

  if not found then
    raise exception 'Ledger entry not found.';
  end if;

  if entry_row.record_type not in (
    'accommodation_revenue',
    'mandatory_charges',
    'partner_commission',
    'closing_agent_commission',
    'referral_reward',
    'owner_agent_deal_commission'
  ) then
    raise exception 'Only payable ledger types can enter payout.';
  end if;

  if next_payout_status in ('approved', 'paid')
    and entry_row.beneficiary_user_id is not null
    and not public.is_partner_payout_verified(entry_row.beneficiary_user_id) then
    raise exception 'Complete HAMLET identity verification for this partner before approving or paying this payout.';
  end if;

  if next_payout_status in ('approved', 'paid')
    and not exists (
      select 1 from public.bookings b
      where b.id = entry_row.booking_id
        and b.status = 'completed'
    ) then
    raise exception 'A payout can only be approved after the booking stay is completed.';
  end if;

  if next_payout_status = 'reversed'
    and entry_row.payout_status = 'paid' then
    raise exception 'A paid payout cannot be reversed here; record a separately audited recovery adjustment.';
  end if;

  update public.booking_payment_records
    set payout_status = next_payout_status,
        status = case when next_payout_status = 'paid' then 'settled' else status end,
        note = coalesce(clean_note, note),
        updated_at = now()
    where id = target_entry_id;

  if entry_row.record_type = 'referral_reward' then
    update public.partner_referral_rewards
      set payout_status = next_payout_status,
          updated_at = now()
      where booking_id = entry_row.booking_id;
  end if;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
    values (
      actor_id,
      'admin',
      'payout_' || next_payout_status,
      entry_row.booking_id,
      entry_row.record_type || ' (' || entry_row.amount || ' NGN) payout → ' || next_payout_status
        || case when clean_note is null then '' else ': ' || clean_note end
    );
end;
$$;

revoke all on function public.update_payout_status(uuid, text, text) from public, anon;
grant execute on function public.update_payout_status(uuid, text, text) to authenticated;

comment on function public.update_payout_status(uuid, text, text) is
  'Admin payout-state update. Only owner settlement and commission ledger types are payable; approval/payment require completed booking status. Bank transfer remains an external action and must be evidenced in the payout note.';
