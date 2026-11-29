import { verifyListings, type VerifierProperty } from './listing-verifier.ts';
import { watchBookings, type WatchedBooking } from './booking-watchdog.ts';
import { reconcileSettlements, type LedgerRow, type ReconBooking } from './settlement-reconciler.ts';
import { coachPartners, type CoachAccess, type CoachBooking, type CoachProperty } from './partner-coach.ts';
import { triageIssues, type TriageIssue } from './issue-triage.ts';
import { buildDigest } from './ops-digest.ts';
import type { LlmConfig } from './llm.ts';
import type { AgentName, SuggestionDraft } from './types.ts';

/** The slice of the Supabase client the orchestrator needs (keeps it testable). */
export interface AgentDb {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(table: string): any;
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export const ALL_AGENTS: AgentName[] = [
  'listing-verifier',
  'booking-watchdog',
  'settlement-reconciler',
  'partner-coach',
  'issue-triage',
  'ops-digest',
];

export interface AgentRunResult {
  agent: AgentName;
  status: 'succeeded' | 'failed';
  created: number;
  refreshed: number;
  resolved: number;
  error?: string;
}

export interface RunOptions {
  agents?: AgentName[];
  now?: Date;
  llm?: LlmConfig;
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>, label: string): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`${label}: ${error.message}`);
  return (data ?? []) as T[];
}

const DAY = 86_400_000;
const isoDaysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY).toISOString();

function lastActivity(created: string, timeline: unknown): string {
  if (!Array.isArray(timeline)) return created;
  let latest = created;
  for (const entry of timeline) {
    const at = (entry as { at?: string } | null)?.at;
    if (typeof at === 'string' && at > latest) latest = at;
  }
  return latest;
}

async function chunked<T>(ids: string[], size: number, load: (slice: string[]) => Promise<T[]>): Promise<T[]> {
  const result: T[] = [];
  for (let i = 0; i < ids.length; i += size) result.push(...(await load(ids.slice(i, i + size))));
  return result;
}

async function collect(agent: AgentName, db: AgentDb, now: Date, llm?: LlmConfig): Promise<SuggestionDraft[]> {
  switch (agent) {
    case 'listing-verifier': {
      const cols = 'id,title,area,public_address,property_type,nightly_rate,bedrooms,capacity,amenities,image_urls,house_rules,status,verification';
      const submitted = await rows<VerifierProperty>(db.from('properties').select(cols).eq('status', 'submitted').limit(200), 'submitted listings');
      if (!submitted.length) return [];
      const approved = await rows<VerifierProperty>(db.from('properties').select(cols).eq('status', 'approved').limit(2000), 'approved listings');
      return verifyListings(submitted, approved);
    }
    case 'booking-watchdog': {
      const cols = 'id,reference,status,created_at,timeline,check_in,check_out,payment_deadline,payment_extension_status,refund_status';
      const live = await rows<WatchedBooking & { timeline: unknown }>(
        db.from('bookings').select(cols)
          .or('status.in.(requested,checking,awaiting_payment,confirmed,disputed),refund_status.eq.pending_review')
          .gte('created_at', isoDaysAgo(now, 180)).limit(1000),
        'live bookings',
      );
      return watchBookings(live.map(b => ({ ...b, last_activity_at: lastActivity(b.created_at, b.timeline) })), now);
    }
    case 'settlement-reconciler': {
      const cols = 'id,reference,status,accommodation_subtotal,hamlet_guest_fee,guest_total,mandatory_total,settlement_total_ngn,international_buffer_ngn_equiv,closing_agent_id,closing_agent_commission_ngn,direct_referrer_id,direct_referrer_reward_ngn,hamlet_allocation_ngn,payment_reserve_ngn,refundable_deposit,refund_status,refund_amount';
      const bookings = await rows<ReconBooking>(
        db.from('bookings').select(cols)
          .in('status', ['confirmed', 'completed', 'no_show', 'disputed', 'refunded', 'cancelled'])
          .gte('created_at', isoDaysAgo(now, 120)).limit(1000),
        'settled bookings',
      );
      const ledger = await chunked(bookings.map(b => b.id), 100, slice =>
        rows<LedgerRow>(db.from('booking_payment_records').select('booking_id,record_type,amount,status,payout_status').in('booking_id', slice), 'ledger'));
      return reconcileSettlements(bookings, ledger);
    }
    case 'partner-coach': {
      const properties = await rows<CoachProperty>(
        db.from('properties').select('id,title,area,status,nightly_rate,image_urls,amenities,created_at,updated_at').in('status', ['approved', 'needs_correction']).limit(2000),
        'partner properties',
      );
      const bookings = await rows<CoachBooking>(
        db.from('bookings').select('id,property_id,status,created_at').gte('created_at', isoDaysAgo(now, 120)).limit(3000),
        'recent bookings',
      );
      const access = await rows<{ property_id: string; user_id: string }>(
        db.from('property_access').select('property_id,user_id').eq('status', 'active').limit(5000),
        'property access',
      );
      const userIds = [...new Set(access.map(a => a.user_id))];
      const profiles = await chunked(userIds, 100, slice =>
        rows<{ id: string; full_name: string }>(db.from('profiles').select('id,full_name').in('id', slice), 'partner profiles'));
      const names = new Map(profiles.map(p => [p.id, p.full_name]));
      const named: CoachAccess[] = access.map(a => ({ ...a, partner_name: names.get(a.user_id) ?? '' }));
      return coachPartners(properties, bookings, named, now);
    }
    case 'issue-triage': {
      const issues = await rows<{
        id: string; reference: string; booking_id: string; category: string; severity: TriageIssue['severity'];
        subject: string; description: string; status: string; created_at: string;
      }>(db.from('booking_issues').select('id,reference,booking_id,category,severity,subject,description,status,created_at').in('status', ['open', 'assigned']).limit(200), 'open issues');
      if (!issues.length) return [];
      const bookings = await chunked([...new Set(issues.map(i => i.booking_id))], 100, slice =>
        rows<{ id: string; status: string; check_in: string }>(db.from('bookings').select('id,status,check_in').in('id', slice), 'issue bookings'));
      const byId = new Map(bookings.map(b => [b.id, b]));
      const joined: TriageIssue[] = issues.map(i => ({
        ...i,
        booking_status: byId.get(i.booking_id)?.status ?? 'unknown',
        check_in: byId.get(i.booking_id)?.check_in ?? now.toISOString().slice(0, 10),
      }));
      return triageIssues(joined, now, llm);
    }
    case 'ops-digest': {
      const pending = await rows<{ agent: string; severity: SuggestionDraft['severity']; title: string; created_at: string }>(
        db.from('agent_suggestions').select('agent,severity,title,created_at').eq('status', 'pending').neq('agent', 'ops-digest').limit(1000),
        'pending suggestions',
      );
      const runs = await rows<{ agent: string; status: string; started_at: string; error: string | null }>(
        db.from('agent_runs').select('agent,status,started_at,error').gte('started_at', isoDaysAgo(now, 2)).limit(500),
        'recent runs',
      );
      return [buildDigest({ pending, runs }, now, ALL_AGENTS.filter(a => a !== 'ops-digest'))];
    }
  }
}

/** Tells the existing operations-email queue about brand-new critical findings. */
async function alertOps(db: AgentDb, draft: SuggestionDraft) {
  await db.from('admin_notifications').insert({
    event_type: 'agent_critical_suggestion',
    title: `Agent Desk: ${draft.title}`,
    message: `${draft.summary}\n\nSuggested next step: ${draft.recommendation}`.slice(0, 1500),
    target_type: draft.targetType,
    target_id: draft.targetId,
    payload: { agent: draft.agent, kind: draft.kind, linkPath: draft.linkPath },
  });
}

export async function runAgent(agent: AgentName, db: AgentDb, options: RunOptions = {}): Promise<AgentRunResult> {
  const now = options.now ?? new Date();
  const { data: run } = await db.from('agent_runs').insert({ agent }).select('id').single();
  const result: AgentRunResult = { agent, status: 'succeeded', created: 0, refreshed: 0, resolved: 0 };
  try {
    const drafts = await collect(agent, db, now, options.llm);
    for (const d of drafts) {
      const { data, error } = await db.rpc('upsert_agent_suggestion', {
        p_agent: d.agent, p_kind: d.kind, p_severity: d.severity, p_target_type: d.targetType,
        p_target_id: d.targetId, p_title: d.title, p_summary: d.summary, p_recommendation: d.recommendation,
        p_evidence: d.evidence, p_link_path: d.linkPath, p_dedupe_key: d.dedupeKey,
      });
      if (error) throw new Error(`save suggestion: ${error.message}`);
      if (data === 'created') {
        result.created += 1;
        if (d.severity === 'critical') await alertOps(db, d);
      } else {
        result.refreshed += 1;
      }
    }
    // Only after a complete pass is it safe to say unseen findings have cleared.
    const { data: closed, error: closeError } = await db.rpc('resolve_stale_agent_suggestions', {
      p_agent: agent, p_seen_dedupe_keys: drafts.map(d => d.dedupeKey),
    });
    if (closeError) throw new Error(`resolve stale: ${closeError.message}`);
    result.resolved = Number(closed ?? 0);
  } catch (error) {
    result.status = 'failed';
    result.error = (error instanceof Error ? error.message : String(error)).slice(0, 500);
  }
  if (run?.id) {
    await db.from('agent_runs').update({
      status: result.status, finished_at: new Date().toISOString(),
      suggestions_created: result.created, suggestions_refreshed: result.refreshed,
      suggestions_resolved: result.resolved, error: result.error ?? null,
    }).eq('id', run.id);
  }
  return result;
}

/** Runs agents in a fixed order. The digest is always last so it sees everyone else's findings. */
export async function runAgents(db: AgentDb, options: RunOptions = {}): Promise<AgentRunResult[]> {
  const wanted = new Set(options.agents?.length ? options.agents : ALL_AGENTS);
  const results: AgentRunResult[] = [];
  for (const agent of ALL_AGENTS.filter(a => wanted.has(a))) {
    results.push(await runAgent(agent, db, options));
  }
  return results;
}
