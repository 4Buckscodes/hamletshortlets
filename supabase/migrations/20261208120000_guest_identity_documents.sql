-- Guest identity: a guest uploads one valid means of identification once; after that they are never asked again.
-- Product rules (2026-12-08): upload unlocks payment immediately; HAMLET reviews afterwards and can reject.
-- Only the guest and active admins can read the files or rows. Hosts and partners never can.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guest-ids', 'guest-ids', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.guest_identity_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  id_type text not null check (id_type in ('passport', 'drivers_licence', 'nin_card', 'voters_card')),
  front_path text not null,
  back_path text,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- One live document per guest: a rejected one can be replaced, an accepted or pending one cannot be duplicated.
create unique index if not exists guest_identity_one_live_per_user
  on public.guest_identity_documents (user_id) where status <> 'rejected';

alter table public.guest_identity_documents enable row level security;
revoke all on public.guest_identity_documents from anon, authenticated;
grant select on public.guest_identity_documents to authenticated;

drop policy if exists "Guests and admins read identity documents" on public.guest_identity_documents;
create policy "Guests and admins read identity documents"
on public.guest_identity_documents for select to authenticated
using (
  user_id = (select auth.uid())
  or (public.has_role('admin') and public.is_account_active())
);

-- Files: a guest writes only inside their own folder and reads only their own; admins read all. Nobody edits or deletes.
drop policy if exists "Guest ID upload to own folder" on storage.objects;
create policy "Guest ID upload to own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'guest-ids'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and (select public.is_account_active())
);

drop policy if exists "Guest ID readable by owner and admins" on storage.objects;
create policy "Guest ID readable by owner and admins"
on storage.objects for select to authenticated
using (
  bucket_id = 'guest-ids'
  and (
    split_part(name, '/', 1) = (select auth.uid())::text
    or (public.has_role('admin') and public.is_account_active())
  )
);

create or replace function public.submit_guest_identity(
  next_id_type text,
  next_front_path text,
  next_back_path text default null,
  consent boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  actor_profile record;
  existing public.guest_identity_documents%rowtype;
  created_id uuid;
begin
  if actor is null then
    raise exception 'Sign in to verify your identity.';
  end if;

  select role, account_status into actor_profile from public.profiles where id = actor;
  if actor_profile.role is distinct from 'guest' then
    raise exception 'Identity verification is for guest accounts.';
  end if;
  if actor_profile.account_status is not null and actor_profile.account_status <> 'active' then
    raise exception 'Your account is not active. Contact HAMLET support.';
  end if;

  select * into existing from public.guest_identity_documents
  where user_id = actor and status <> 'rejected' limit 1;
  if found then
    return jsonb_build_object('id', existing.id, 'status', existing.status, 'already_on_file', true);
  end if;

  if consent is not true then
    raise exception 'Please agree to HAMLET keeping your ID for verification.';
  end if;
  if next_id_type not in ('passport', 'drivers_licence', 'nin_card', 'voters_card') then
    raise exception 'Choose a valid type of ID.';
  end if;
  if coalesce(next_front_path, '') = '' or split_part(next_front_path, '/', 1) <> actor::text or next_front_path like '%..%' then
    raise exception 'Upload a clear photo of the front of your ID.';
  end if;
  if next_id_type <> 'passport' and coalesce(next_back_path, '') = '' then
    raise exception 'Upload the back of your ID as well.';
  end if;
  if coalesce(next_back_path, '') <> '' and (split_part(next_back_path, '/', 1) <> actor::text or next_back_path like '%..%') then
    raise exception 'The back of your ID could not be read. Upload it again.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'guest-ids' and o.name = next_front_path) then
    raise exception 'The front of your ID did not finish uploading. Try again.';
  end if;
  if coalesce(next_back_path, '') <> ''
     and not exists (select 1 from storage.objects o where o.bucket_id = 'guest-ids' and o.name = next_back_path) then
    raise exception 'The back of your ID did not finish uploading. Try again.';
  end if;

  insert into public.guest_identity_documents (user_id, id_type, front_path, back_path)
  values (actor, next_id_type, next_front_path, nullif(next_back_path, ''))
  returning id into created_id;

  return jsonb_build_object('id', created_id, 'status', 'submitted', 'already_on_file', false);
end;
$$;

revoke all on function public.submit_guest_identity(text, text, text, boolean) from public, anon;
grant execute on function public.submit_guest_identity(text, text, text, boolean) to authenticated, service_role;

create or replace function public.my_guest_identity_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('status', d.status, 'id_type', d.id_type, 'review_note', d.review_note)
     from public.guest_identity_documents d
     where d.user_id = (select auth.uid())
     order by d.created_at desc limit 1),
    jsonb_build_object('status', 'none')
  );
$$;

revoke all on function public.my_guest_identity_status() from public, anon;
grant execute on function public.my_guest_identity_status() to authenticated, service_role;

create or replace function public.review_guest_identity(target_document_id uuid, next_status text, note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null or not (public.has_role('admin') and public.is_account_active()) then
    raise exception 'Only HAMLET admins can review identity documents.';
  end if;
  if next_status not in ('approved', 'rejected') then
    raise exception 'Choose approved or rejected.';
  end if;
  if next_status = 'rejected' and coalesce(btrim(note), '') = '' then
    raise exception 'Tell the guest what to fix, so they can upload again.';
  end if;

  update public.guest_identity_documents
  set status = next_status, review_note = nullif(btrim(coalesce(note, '')), ''), reviewed_by = actor, reviewed_at = now()
  where id = target_document_id;
  if not found then
    raise exception 'Identity document not found.';
  end if;

  return jsonb_build_object('id', target_document_id, 'status', next_status);
end;
$$;

revoke all on function public.review_guest_identity(uuid, text, text) from public, anon;
grant execute on function public.review_guest_identity(uuid, text, text) to authenticated, service_role;
