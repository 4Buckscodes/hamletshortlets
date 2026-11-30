-- Admin payout guardrails: only earning/owner-settlement ledger rows can be paid.
-- Approval and payment require a completed stay. Reversals remain available for
-- unpaid payable rows when a booking exits or an allocation is found to be invalid.

create or replace function pg_temp.hamlet_replace_once(
  definition text,
  old_text text,
  new_text text,
  label text
)
returns text
language plpgsql
as $$
begin
  if (length(definition) - length(replace(definition, old_text, ''))) / length(old_text) <> 1 then
    raise exception '%: expected function text not recognised; patch manually.', label;
  end if;
  return replace(definition, old_text, new_text);
end;
$$;

do $migration$
declare
  definition text;
  patched text;
begin
  definition := pg_get_functiondef(
    'public.update_payout_status(uuid,text,text)'::regprocedure
  );

  if position('Only payable ledger types can enter payout.' in definition) = 0 then
    patched := pg_temp.hamlet_replace_once(
      definition,
      '  if not found then
    raise exception ''Ledger entry not found.'';
  end if;

  update public.booking_payment_records',
      '  if not found then
    raise exception ''Ledger entry not found.'';
  end if;

  if entry_row.record_type not in (
    ''accommodation_revenue'',
    ''mandatory_charges'',
    ''partner_commission'',
    ''closing_agent_commission'',
    ''referral_reward'',
    ''owner_agent_deal_commission''
  ) then
    raise exception ''Only payable ledger types can enter payout.'';
  end if;

  if next_payout_status in (''approved'', ''paid'')
    and not exists (
      select 1 from public.bookings b
      where b.id = entry_row.booking_id
        and b.status = ''completed''
    ) then
    raise exception ''A payout can only be approved after the booking stay is completed.'';
  end if;

  if next_payout_status = ''reversed''
    and entry_row.payout_status = ''paid'' then
    raise exception ''A paid payout cannot be reversed here; record a separately audited recovery adjustment.'';
  end if;

  update public.booking_payment_records',
      'update_payout_status() payout eligibility guard'
    );
    execute patched;
  end if;
end;
$migration$;

comment on function public.update_payout_status(uuid, text, text) is
  'Admin payout-state update. Only owner settlement and commission ledger types are payable; approval/payment require completed booking status. Bank transfer remains an external action and must be evidenced in the payout note.';
