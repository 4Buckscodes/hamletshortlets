-- Agent Desk: shared work queue for HAMLET's operations agents.
--
-- Agents (listing verifier, booking watchdog, settlement reconciler, partner
-- coach, issue triage) never change bookings, listings, payouts or refunds.
-- They write *suggestions* here. An administrator approves or dismisses each
-- one in /admin/agents and then carries it out through the existing admin
-- screens, so every consequential action keeps its existing RPC, RLS and audit
-- trail.
--
--   agent_runs         one row per agent execution (health, counts, errors)
--   agent_suggestions  the queue; deduplicated by (agent, dedupe_key)

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  suggestions_created integer not null default 0,
  suggestions_refreshed integer not null default 0,
  suggestions_resolved integer not null default 0,
  error text
);

create index if not exists agent_runs_agent_started_idx
  on public.agent_runs (agent, started_at desc);

create table if not exists public.agent_suggestions (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  kind text not null,
  severity text not null default 'medium' check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  target_type text not null check (target_type in ('property', 'booking', 'issue', 'partner', 'platform')),
  target_id text,
  title text not null,
  summary text not null,
  recommendation text not null default '',
  evidence jsonb not null default '{}'::jsonb,
  link_path text,
  -- Stable key so a re-run refreshes the same row instead of duplicating it.
  dedupe_key text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'dismissed', 'resolved')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (agent, dedupe_key)
);

create index if not exists agent_suggestions_queue_idx
  on public.agent_suggestions (status, severity, last_seen_at desc);
create index if not exists agent_suggestions_target_idx
  on public.agent_suggestions (target_type, target_id);

alter table public.agent_runs enable row level security;
alter table public.agent_suggestions enable row level security;

revoke all on public.agent_runs from public, anon, authenticated;
revoke all on public.agent_suggestions from public, anon, authenticated;
grant select on public.agent_runs to authenticated;
grant select on public.agent_suggestions to authenticated;
grant all on public.agent_runs to service_role;
grant all on public.agent_suggestions to service_role;

drop policy if exists "Admins can read agent runs" on public.agent_runs;
create policy "Admins can read agent runs"
  on public.agent_runs for select to authenticated
  using (public.has_role('admin'));

drop policy if exists "Admins can read agent suggestions" on public.agent_suggestions;
create policy "Admins can read agent suggestions"
  on public.agent_suggestions for select to authenticated
  using (public.has_role('admin'));

-- Admin decision. Agents cannot call this; only a signed-in administrator can,
-- and the decision is written to the audit log.
create or replace function public.decide_agent_suggestion(
  target_suggestion_id uuid,
  decision text,
  note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  suggestion public.agent_suggestions%rowtype;
begin
  if (select auth.uid()) is null or not public.has_role('admin') then
    raise exception 'Only administrators can decide agent suggestions.';
  end if;

  if decision not in ('approved', 'dismissed', 'resolved') then
    raise exception 'Unsupported decision %.', decision;
  end if;

  if decision = 'dismissed' and length(btrim(coalesce(note, ''))) < 5 then
    raise exception 'Add a short reason when dismissing a suggestion.';
  end if;

  select * into suggestion
    from public.agent_suggestions
    where id = target_suggestion_id
    for update;

  if not found then
    raise exception 'Suggestion not found.';
  end if;

  update public.agent_suggestions
    set status = decision,
        decided_by = (select auth.uid()),
        decided_at = now(),
        decision_note = nullif(btrim(coalesce(note, '')), '')
    where id = target_suggestion_id;

  insert into public.admin_audit_log (actor_id, actor_role, action, target, detail)
  values (
    (select auth.uid()),
    'admin',
    'agent_suggestion_' || decision,
    suggestion.agent || ':' || suggestion.kind || ':' || coalesce(suggestion.target_id, 'platform'),
    left(suggestion.title || coalesce(' — ' || nullif(btrim(coalesce(note, '')), ''), ''), 500)
  );
end;
$$;

revoke all on function public.decide_agent_suggestion(uuid, text, text) from public, anon;
grant execute on function public.decide_agent_suggestion(uuid, text, text) to authenticated;

-- Upsert used by the agents (service role only). A dismissed suggestion stays
-- dismissed unless the situation gets worse (higher severity), so agents do not
-- nag the same finding every run.
create or replace function public.upsert_agent_suggestion(
  p_agent text,
  p_kind text,
  p_severity text,
  p_target_type text,
  p_target_id text,
  p_title text,
  p_summary text,
  p_recommendation text,
  p_evidence jsonb,
  p_link_path text,
  p_dedupe_key text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing public.agent_suggestions%rowtype;
  rank_of constant jsonb := '{"info":0,"low":1,"medium":2,"high":3,"critical":4}';
begin
  select * into existing
    from public.agent_suggestions
    where agent = p_agent and dedupe_key = p_dedupe_key
    for update;

  if not found then
    insert into public.agent_suggestions (
      agent, kind, severity, target_type, target_id, title, summary,
      recommendation, evidence, link_path, dedupe_key
    ) values (
      p_agent, p_kind, p_severity, p_target_type, p_target_id, p_title, p_summary,
      coalesce(p_recommendation, ''), coalesce(p_evidence, '{}'::jsonb), p_link_path, p_dedupe_key
    );
    return 'created';
  end if;

  update public.agent_suggestions
    set severity = p_severity,
        title = p_title,
        summary = p_summary,
        recommendation = coalesce(p_recommendation, ''),
        evidence = coalesce(p_evidence, '{}'::jsonb),
        link_path = p_link_path,
        last_seen_at = now(),
        -- Reopen a resolved/dismissed finding only when it has become more severe.
        status = case
          when existing.status in ('dismissed', 'resolved')
            and (rank_of ->> p_severity)::int > (rank_of ->> existing.severity)::int
            then 'pending'
          else existing.status
        end
    where id = existing.id;

  return 'refreshed';
end;
$$;

-- Marks pending suggestions the agent no longer sees as resolved (the problem
-- went away on its own, e.g. the partner replied or the payment landed).
create or replace function public.resolve_stale_agent_suggestions(
  p_agent text,
  p_seen_dedupe_keys text[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_count integer;
begin
  with closed as (
    update public.agent_suggestions
      set status = 'resolved',
          decided_at = now(),
          decision_note = 'No longer detected by the agent.'
      where agent = p_agent
        and status = 'pending'
        and not (dedupe_key = any (coalesce(p_seen_dedupe_keys, '{}')))
      returning 1
  )
  select count(*) into resolved_count from closed;
  return coalesce(resolved_count, 0);
end;
$$;

revoke all on function public.upsert_agent_suggestion(text, text, text, text, text, text, text, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.resolve_stale_agent_suggestions(text, text[]) from public, anon, authenticated;
grant execute on function public.upsert_agent_suggestion(text, text, text, text, text, text, text, text, jsonb, text, text) to service_role;
grant execute on function public.resolve_stale_agent_suggestions(text, text[]) to service_role;
