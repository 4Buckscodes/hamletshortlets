-- Guests also give the full name and date of birth shown on their ID, so reviewers can match them.
alter table public.guest_identity_documents
  add column if not exists full_name_on_id text,
  add column if not exists date_of_birth date;

drop function if exists public.submit_guest_identity(text, text, text, boolean);

create or replace function public.submit_guest_identity(
  next_id_type text,
  next_front_path text,
  next_back_path text default null,
  consent boolean default false,
  next_full_name text default null,
  next_date_of_birth date default null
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
  if char_length(btrim(coalesce(next_full_name, ''))) < 3 or btrim(next_full_name) !~ '\s' then
    raise exception 'Enter your full name exactly as it appears on your ID.';
  end if;
  if next_date_of_birth is null or next_date_of_birth >= current_date or next_date_of_birth < date '1900-01-01' then
    raise exception 'Enter your date of birth as it appears on your ID.';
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

  insert into public.guest_identity_documents (user_id, id_type, front_path, back_path, full_name_on_id, date_of_birth)
  values (actor, next_id_type, next_front_path, nullif(next_back_path, ''), btrim(next_full_name), next_date_of_birth)
  returning id into created_id;

  return jsonb_build_object('id', created_id, 'status', 'submitted', 'already_on_file', false);
end;
$$;

revoke all on function public.submit_guest_identity(text, text, text, boolean, text, date) from public, anon;
grant execute on function public.submit_guest_identity(text, text, text, boolean, text, date) to authenticated, service_role;
