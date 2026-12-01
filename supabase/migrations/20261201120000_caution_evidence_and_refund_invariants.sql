-- Private, immutable evidence storage and strict caution-deposit settlement transitions.
-- Evidence files are uploaded to this bucket; only booking-linked metadata is stored on the deposit row.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'caution-evidence',
  'caution-evidence',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 8388608,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Caution evidence readable by booking parties" on storage.objects;
create policy "Caution evidence readable by booking parties"
on storage.objects for select to authenticated
using (
  bucket_id = 'caution-evidence'
  and exists (
    select 1
    from public.booking_caution_deposits d
    where d.booking_id = split_part(name, '/', 1)
      and (
        d.guest_id = (select auth.uid())
        or public.can_manage_property(d.property_id)
        or (public.has_role('admin') and public.is_account_active())
      )
  )
);

drop policy if exists "Caution evidence upload by authorised operators" on storage.objects;
create policy "Caution evidence upload by authorised operators"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'caution-evidence'
  and (select public.is_account_active())
  and exists (
    select 1
    from public.booking_caution_deposits d
    where d.booking_id = split_part(name, '/', 1)
      and (
        public.can_manage_property(d.property_id)
        or public.has_role('admin')
      )
  )
);

-- Linked evidence cannot be deleted. Unlinked uploads may be removed by an authorised operator
-- if the metadata RPC fails, preventing abandoned private files from accumulating.
drop policy if exists "Caution evidence cleanup for unlinked uploads" on storage.objects;
create policy "Caution evidence cleanup for unlinked uploads"
on storage.objects for delete to authenticated
using (
  bucket_id = 'caution-evidence'
  and (select public.is_account_active())
  and exists (
    select 1
    from public.booking_caution_deposits d
    where d.booking_id = split_part(name, '/', 1)
      and (
        public.can_manage_property(d.property_id)
        or public.has_role('admin')
      )
      and not (coalesce(d.evidence, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('path', name)))
  )
);

-- Linked evidence remains append-only: no UPDATE policy is provided.
create or replace function public.transition_caution_deposit(
  target_booking_id text,
  next_status text,
  deducted_ngn integer default 0,
  refunded_ngn integer default 0,
  inspection_note text default null,
  deduction_note text default null,
  refund_ref text default null,
  evidence_items jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  actor_name text;
  dep_row public.booking_caution_deposits%rowtype;
  booking_ref text;
  clean_inspection text := nullif(btrim(coalesce(inspection_note, '')), '');
  clean_deduction text := nullif(btrim(coalesce(deduction_note, '')), '');
  clean_ref text := nullif(btrim(coalesce(refund_ref, '')), '');
  operator_label text;
  evidence_item jsonb;
  evidence_path text;
  evidence_mime text;
  evidence_size bigint;
begin
  if actor_id is null or not public.is_account_active() then
    raise exception 'Sign in with an active account to manage caution deposits.';
  end if;

  select * into dep_row
  from public.booking_caution_deposits
  where booking_id = target_booking_id
  for update;

  if not found then
    raise exception 'Caution deposit record not found for this booking.';
  end if;

  select role, full_name into actor_role, actor_name
  from public.profiles where id = actor_id;

  if actor_role = 'partner' or (actor_role <> 'admin' and public.has_role('partner')) then
    if not public.can_manage_property(dep_row.property_id) then
      raise exception 'You are not authorised to submit inspection reports for this property.';
    end if;
    if next_status not in ('inspection_pending', 'disputed') then
      raise exception 'Partners may submit inspection notes or flag caution deposit disputes; final refund execution requires HAMLET admin.';
    end if;
  elsif actor_role <> 'admin' then
    raise exception 'Only authorised property managers and administrators can update caution deposits.';
  end if;

  if next_status not in (
    'due', 'received', 'inspection_pending', 'refund_approved',
    'partially_refunded', 'disputed', 'refund_completed'
  ) then
    raise exception 'Unsupported caution deposit status %.', next_status;
  end if;

  if coalesce(deducted_ngn, 0) < 0 or coalesce(refunded_ngn, 0) < 0
    or coalesce(deducted_ngn, 0) + coalesce(refunded_ngn, 0) > dep_row.amount_ngn then
    raise exception 'Caution deduction and refund must be non-negative and cannot exceed the deposit.';
  end if;

  if coalesce(deducted_ngn, 0) > 0 and length(coalesce(clean_deduction, '')) < 8 then
    raise exception 'A documented deduction reason (min 8 characters) is required when deducting from a caution deposit.';
  end if;

  if next_status = 'refund_completed' and (
    coalesce(deducted_ngn, 0) <> 0
    or coalesce(refunded_ngn, 0) <> dep_row.amount_ngn
    or clean_ref is null
  ) then
    raise exception 'A completed full refund must return the entire deposit, have no deduction, and include a payment reference.';
  end if;

  if next_status = 'partially_refunded' and (
    coalesce(deducted_ngn, 0) <= 0
    or coalesce(refunded_ngn, 0) <= 0
    or coalesce(deducted_ngn, 0) + coalesce(refunded_ngn, 0) <> dep_row.amount_ngn
    or clean_ref is null
  ) then
    raise exception 'A partial refund must account for the full deposit as a documented deduction plus a referenced refund.';
  end if;

  if next_status in ('inspection_pending', 'refund_approved', 'disputed')
    and coalesce(refunded_ngn, 0) > 0 then
    raise exception 'Do not record transferred refund amounts before selecting a completed refund status.';
  end if;

  if next_status = 'refund_approved' and actor_role <> 'admin' then
    raise exception 'Only HAMLET administrators can approve a caution refund.';
  end if;

  if evidence_items is not null then
    if jsonb_typeof(evidence_items) <> 'array' or jsonb_array_length(evidence_items) > 10 then
      raise exception 'Caution evidence must be an array containing no more than 10 files.';
    end if;

    if not (coalesce(dep_row.evidence, '[]'::jsonb) <@ evidence_items) then
      raise exception 'Existing caution evidence cannot be removed or replaced.';
    end if;

    for evidence_item in select value from jsonb_array_elements(evidence_items)
    loop
      if dep_row.evidence @> jsonb_build_array(evidence_item) then
        continue;
      end if;

      evidence_path := evidence_item ->> 'path';
      evidence_mime := evidence_item ->> 'content_type';
      evidence_size := nullif(evidence_item ->> 'size_bytes', '')::bigint;

      if coalesce(evidence_item ->> 'file_name', '') = ''
        or coalesce(evidence_item ->> 'uploaded_by', '') <> actor_id::text
        or evidence_path is null
        or evidence_path !~ ('^' || target_booking_id || '/[A-Za-z0-9._-]+$')
        or evidence_mime is null
        or evidence_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
        or evidence_size is null or evidence_size < 1 or evidence_size > 8388608 then
        raise exception 'Caution evidence metadata is invalid or exceeds the permitted file limits.';
      end if;

      if not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'caution-evidence' and o.name = evidence_path
      ) then
        raise exception 'Uploaded caution evidence file was not found in private storage.';
      end if;
    end loop;
  end if;

  select reference into booking_ref from public.bookings where id = dep_row.booking_id;
  operator_label := coalesce(nullif(actor_name, ''), 'HAMLET operator');

  update public.booking_caution_deposits
  set status = next_status,
      deducted_amount_ngn = coalesce(deducted_ngn, deducted_amount_ngn),
      refunded_amount_ngn = coalesce(refunded_ngn, refunded_amount_ngn),
      inspection_notes = coalesce(clean_inspection, inspection_notes),
      deduction_reason = coalesce(clean_deduction, deduction_reason),
      refund_reference = coalesce(clean_ref, refund_reference),
      evidence = coalesce(evidence_items, evidence),
      decision_by = case when actor_role = 'admin' then actor_id else decision_by end,
      decision_at = case when actor_role = 'admin' then now() else decision_at end,
      updated_at = now()
  where id = dep_row.id;

  if actor_role = 'admin' and next_status in ('partially_refunded', 'refund_completed') then
    if coalesce(deducted_ngn, 0) > 0 then
      insert into public.booking_payment_records (
        booking_id, record_type, amount, provider_reference, status,
        recorded_by, description, variance, note, operator_name
      )
      values (
        dep_row.booking_id, 'caution_deduction', deducted_ngn,
        coalesce(clean_ref, dep_row.booking_id) || ':caution_deduction',
        'reconciled', actor_id, 'Caution deposit deduction — ' || clean_deduction,
        0, clean_deduction, operator_label
      )
      on conflict (provider_reference, record_type, booking_id)
        where provider_reference is not null do nothing;
    end if;

    if coalesce(refunded_ngn, 0) > 0 then
      insert into public.booking_payment_records (
        booking_id, record_type, amount, provider_reference, status,
        recorded_by, description, variance, note, operator_name
      )
      values (
        dep_row.booking_id, 'caution_refund', refunded_ngn,
        coalesce(clean_ref, dep_row.booking_id) || ':caution_refund',
        'reconciled', actor_id, 'Caution deposit refunded to guest post-inspection',
        0, clean_inspection, operator_label
      )
      on conflict (provider_reference, record_type, booking_id)
        where provider_reference is not null do nothing;
    end if;
  end if;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id, actor_role, 'caution_deposit_' || next_status,
    coalesce(booking_ref, dep_row.booking_id),
    'Caution deposit (' || dep_row.amount_ngn || ' NGN) → ' || next_status
      || '; deducted: ' || coalesce(deducted_ngn, 0) || ' NGN'
      || '; refunded: ' || coalesce(refunded_ngn, 0) || ' NGN'
      || '; evidence files: ' || jsonb_array_length(coalesce(evidence_items, dep_row.evidence, '[]'::jsonb))
  );
end;
$$;

revoke all on function public.transition_caution_deposit(text, text, integer, integer, text, text, text, jsonb)
  from public, anon;
grant execute on function public.transition_caution_deposit(text, text, integer, integer, text, text, text, jsonb)
  to authenticated;


-- Ledger reconciliation is separate from payout approval/payment.
-- This RPC never changes a financial amount or a beneficiary payout status.
create or replace function public.reconcile_booking_payment_record(
  target_entry_id uuid,
  next_status text,
  reconciliation_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  entry_row public.booking_payment_records%rowtype;
  clean_note text := nullif(btrim(coalesce(reconciliation_note, '')), '');
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only active administrators can reconcile payment ledger records.';
  end if;

  if next_status not in ('recorded', 'pending', 'flagged', 'reconciled') then
    raise exception 'Unsupported ledger reconciliation status %.', next_status;
  end if;

  if length(coalesce(clean_note, '')) < 8 then
    raise exception 'A reconciliation note of at least 8 characters is required.';
  end if;

  select * into entry_row
  from public.booking_payment_records
  where id = target_entry_id
  for update;

  if not found then
    raise exception 'Payment ledger record not found.';
  end if;

  if entry_row.status = 'settled' then
    raise exception 'Settled ledger records are immutable; record a separately audited adjustment.';
  end if;

  if next_status = 'reconciled' and entry_row.variance <> 0
    and clean_note is null then
    raise exception 'A documented explanation is required to reconcile a record with a payment variance.';
  end if;

  update public.booking_payment_records
  set status = next_status,
      note = clean_note,
      updated_at = now()
  where id = target_entry_id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'admin', 'ledger_' || next_status, entry_row.booking_id,
    entry_row.record_type || ' (' || entry_row.amount || ' NGN) reconciliation → ' || next_status
      || '; variance: ' || entry_row.variance || ' NGN; note: ' || clean_note
  );
end;
$$;

revoke all on function public.reconcile_booking_payment_record(uuid, text, text)
  from public, anon;
grant execute on function public.reconcile_booking_payment_record(uuid, text, text)
  to authenticated;


-- Refund provider references are globally unique so concurrent retries cannot book the same transfer twice.
create unique index if not exists booking_refund_provider_reference_unique
  on public.booking_payment_records (provider_reference)
  where record_type = 'refund' and provider_reference is not null;

-- A booking refund is only marked processed after the external transfer has a real provider/bank reference.
-- Replays of the same provider reference are idempotent; a reference cannot be reused for another booking.
create or replace function public.record_booking_refund(
  target_booking_id text,
  refund_amount_naira integer,
  provider_ref text default null,
  refund_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  admin_name text;
  booking_row public.bookings%rowtype;
  prior_refund public.booking_payment_records%rowtype;
  max_refundable integer;
  clean_note text := btrim(coalesce(refund_note, ''));
  clean_ref text := nullif(btrim(coalesce(provider_ref, '')), '');
  operator_label text;
begin
  if actor_id is null or not public.has_role('admin') or not public.is_account_active() then
    raise exception 'Only administrators can record booking refunds, and the account must be active.';
  end if;

  if length(clean_note) < 8 then
    raise exception 'A refund note (min 8 characters) is required.';
  end if;

  if clean_ref is null then
    raise exception 'A completed bank or payment-provider refund reference is required before recording a refund as processed.';
  end if;

  select * into booking_row
  from public.bookings
  where id = target_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  select * into prior_refund
  from public.booking_payment_records
  where provider_reference = clean_ref and record_type = 'refund'
  limit 1;

  if found then
    if prior_refund.booking_id = booking_row.id and prior_refund.amount = refund_amount_naira then
      return;
    end if;
    raise exception 'This refund reference is already linked to another refund record.';
  end if;

  if booking_row.status not in ('cancelled', 'disputed', 'no_show') then
    raise exception 'Refunds can only be recorded for cancelled, disputed, or no-show bookings.';
  end if;

  max_refundable := booking_row.guest_total + booking_row.refundable_deposit;
  if refund_amount_naira is null or refund_amount_naira <= 0 or refund_amount_naira > max_refundable then
    raise exception 'Refund amount must be positive and cannot exceed booking total plus deposit (% NGN).', max_refundable;
  end if;

  select full_name into admin_name from public.profiles where id = actor_id;
  operator_label := coalesce(nullif(admin_name, ''), 'HAMLET administrator');

  update public.bookings
  set status = 'refunded',
      refund_status = 'processed',
      refund_amount = refund_amount_naira,
      timeline = coalesce(timeline, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'at', now(),
        'label', 'Refund transfer recorded',
        'actor', operator_label || ' (admin)',
        'detail', refund_amount_naira || ' NGN · ' || clean_note || ' · Ref ' || clean_ref
      ))
  where id = booking_row.id;

  insert into public.booking_payment_records (
    booking_id, record_type, amount, provider_reference, status,
    recorded_by, description, variance, note, operator_name
  )
  values (
    booking_row.id, 'refund', refund_amount_naira, clean_ref, 'reconciled',
    actor_id, 'Guest refund transfer recorded — ' || clean_note,
    0, clean_note, operator_label
  );

  perform public.reverse_booking_commissions_and_referrals(
    booking_row.id, 'refunded (' || clean_note || ')', actor_id, operator_label
  );

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    actor_id, 'admin', 'booking_refunded', booking_row.reference,
    'Refund transfer recorded: ' || refund_amount_naira || ' NGN (ref ' || clean_ref || '): ' || clean_note
  );
end;
$$;

revoke all on function public.record_booking_refund(text, integer, text, text) from public, anon;
grant execute on function public.record_booking_refund(text, integer, text, text) to authenticated;
