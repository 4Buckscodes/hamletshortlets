-- HAMLET's own copy of the provider (RayProp) Lagos listings.
--
-- The rayprop-sync edge function refreshes this table every few hours, gently and one page at a
-- time. The homepage, Explore Stays and the state list read from it, so browsing never depends on
-- live provider calls and a provider outage or block cannot empty the pages. Only the sanitised
-- public summary is stored (no host details), and nothing here is readable by guests or visitors:
-- the public lookup function reads it with the service role and returns that summary.
begin;

create table if not exists public.provider_listings (
  provider text not null check (provider = 'rayprop'),
  listing_id text not null check (length(btrim(listing_id)) between 1 and 80),
  -- Order in which the provider returned the listing during the last scan.
  position integer not null default 0,
  state text,
  city text,
  neighborhood text,
  bedrooms integer,
  summary jsonb not null,
  seen_at timestamptz not null default now(),
  primary key (provider, listing_id)
);

create index if not exists provider_listings_state_position_idx
  on public.provider_listings (provider, lower(state), position);
create index if not exists provider_listings_city_idx
  on public.provider_listings (provider, lower(city));

create table if not exists public.provider_sync_runs (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider = 'rayprop'),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'complete', 'partial', 'failed')),
  pages_read integer not null default 0,
  listings_seen integer not null default 0,
  error text
);

create index if not exists provider_sync_runs_started_idx
  on public.provider_sync_runs (provider, started_at desc);

alter table public.provider_listings enable row level security;
alter table public.provider_sync_runs enable row level security;

revoke all on public.provider_listings from public, anon, authenticated;
revoke all on public.provider_sync_runs from public, anon, authenticated;
grant all on public.provider_listings, public.provider_sync_runs to service_role;

-- State list for the filter, straight from the copy (no provider calls).
create or replace function public.provider_listing_states(target_provider text default 'rayprop')
returns table(name text, listing_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select l.state, count(*)::integer
  from public.provider_listings l
  where l.provider = target_provider
    and l.state is not null
    and btrim(l.state) <> ''
  group by l.state
  order by l.state;
$$;

revoke all on function public.provider_listing_states(text) from public, anon, authenticated;
grant execute on function public.provider_listing_states(text) to service_role;

-- Refresh every 6 hours (same secret-header pattern as the email and exchange-rate jobs).
do $schedule$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'hamlet-rayprop-sync';
    execute $cron$
      select cron.schedule(
        'hamlet-rayprop-sync',
        '17 */6 * * *',
        $job$
        select net.http_post(
          url := 'https://jopnnevqnwrpldrojmdu.supabase.co/functions/v1/rayprop-sync',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', 'sb_publishable_x3rhVUomAGCOccPuoDXrDw_sSpdya7W',
            'x-hamlet-internal-secret',
              (select decrypted_secret from vault.decrypted_secrets where name = 'hamlet_email_dispatch_secret')
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 120000
        );
        $job$
      )
    $cron$;
  end if;
end;
$schedule$;

commit;
