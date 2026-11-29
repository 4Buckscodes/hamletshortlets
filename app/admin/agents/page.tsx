'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader } from '@/components/site/SiteShell';
import { AdminNav } from '../admin-nav';

type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
type Suggestion = {
  id: string;
  agent: string;
  kind: string;
  severity: Severity;
  title: string;
  summary: string;
  recommendation: string;
  evidence: Record<string, unknown>;
  link_path: string | null;
  status: 'pending' | 'approved' | 'dismissed' | 'resolved';
  decision_note: string | null;
  last_seen_at: string;
};
type Run = { agent: string; status: string; started_at: string; error: string | null };

const RANK: Record<Severity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
const SEVERITY_STYLE: Record<Severity, string> = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-900 border-orange-200',
  medium: 'bg-amber-100 text-amber-900 border-amber-200',
  low: 'bg-sky-100 text-sky-900 border-sky-200',
  info: 'bg-ink-100 text-ink-700 border-ink-200',
};
const AGENT_LABEL: Record<string, string> = {
  'listing-verifier': 'Listing verifier',
  'booking-watchdog': 'Booking watchdog',
  'settlement-reconciler': 'Settlement reconciler',
  'partner-coach': 'Partner coach',
  'issue-triage': 'Issue triage',
  'ops-digest': 'Daily brief',
};

function ago(iso: string, nowMs: number): string {
  const minutes = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
}

export default function AdminAgentsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const [agentFilter, setAgentFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [dismissing, setDismissing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    if (!db) { setError('Agent Desk is not configured.'); setLoading(false); return; }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) { window.location.assign('/signin?next=/admin/agents'); return; }
    const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') { setAllowed(false); setLoading(false); return; }
    setAllowed(true);
    const [suggestions, recent] = await Promise.all([
      db.from('agent_suggestions')
        .select('id,agent,kind,severity,title,summary,recommendation,evidence,link_path,status,decision_note,last_seen_at')
        .neq('status', 'resolved').order('last_seen_at', { ascending: false }).limit(300),
      db.from('agent_runs').select('agent,status,started_at,error').order('started_at', { ascending: false }).limit(60),
    ]);
    if (suggestions.error) setError('Could not load suggestions. Has the Agent Desk migration been applied?');
    else { setItems((suggestions.data || []) as Suggestion[]); setError(''); }
    setRuns((recent.data || []) as Run[]);
    setLoadedAt(Date.now());
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function decide(id: string, decision: 'approved' | 'dismissed' | 'resolved', text?: string) {
    if (!db) return;
    setBusyId(id);
    setError('');
    const { error: rpcError } = await db.rpc('decide_agent_suggestion', {
      target_suggestion_id: id, decision, note: text?.trim() || null,
    });
    setBusyId('');
    if (rpcError) { setError(rpcError.message); return; }
    setDismissing(null);
    setNote('');
    await load();
  }

  const lastRunByAgent = useMemo(() => {
    const map = new Map<string, Run>();
    for (const run of runs) if (!map.has(run.agent)) map.set(run.agent, run);
    return map;
  }, [runs]);

  const visible = items
    .filter(item => (tab === 'pending' ? item.status === 'pending' : item.status !== 'pending'))
    .filter(item => agentFilter === 'all' || item.agent === agentFilter)
    .sort((a, b) => RANK[b.severity] - RANK[a.severity] || b.last_seen_at.localeCompare(a.last_seen_at));
  const pendingCount = items.filter(item => item.status === 'pending').length;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Agent Desk</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">What needs a person today</h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600">
              Agents watch listings, bookings, payments, partners and support issues. They suggest; you decide.
              Nothing here moves money, approves a listing or messages a guest on its own.
            </p>
          </div>
          {allowed && <AdminNav current="agents" />}
        </div>

        {error && <p className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">{error}</p>}

        {loading ? <p className="mt-8 text-sm text-ink-600">Loading…</p>
          : !allowed ? <p className="mt-8 text-sm text-red-800">Administrator access required.</p> : (
          <>
            <section aria-label="Agent health" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.keys(AGENT_LABEL).map(agent => {
                const run = lastRunByAgent.get(agent);
                const stale = !run || run.status !== 'succeeded' || loadedAt - new Date(run.started_at).getTime() > 6 * 3_600_000;
                return (
                  <button
                    key={agent} type="button"
                    onClick={() => setAgentFilter(agentFilter === agent ? 'all' : agent)}
                    className={`rounded-2xl border p-4 text-left ${agentFilter === agent ? 'border-brass-500 bg-brass-200/30' : 'border-ink-100 bg-white'}`}
                  >
                    <span className="flex items-center justify-between text-sm font-bold text-ink-900">
                      {AGENT_LABEL[agent]}
                      <span className={`text-[11px] font-extrabold ${stale ? 'text-red-700' : 'text-emerald-700'}`}>{stale ? 'Needs attention' : 'Running'}</span>
                    </span>
                    <span className="mt-1 block text-xs text-ink-500">
                      {run ? `Last run ${ago(run.started_at, loadedAt)}${run.error ? ` · ${run.error}` : ''}` : 'Has not run yet'}
                      {' · '}{items.filter(i => i.agent === agent && i.status === 'pending').length} open
                    </span>
                  </button>
                );
              })}
            </section>

            <div className="mt-6 flex gap-2" role="tablist">
              {(['pending', 'decided'] as const).map(value => (
                <button
                  key={value} type="button" role="tab" aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`min-h-[44px] rounded-full border px-4 text-xs font-bold ${tab === value ? 'border-ink-900 bg-ink-900 text-white' : 'border-ink-200 bg-white text-ink-800'}`}
                >
                  {value === 'pending' ? `To review (${pendingCount})` : 'Already decided'}
                </button>
              ))}
              {agentFilter !== 'all' && (
                <button type="button" onClick={() => setAgentFilter('all')} className="min-h-[44px] rounded-full border border-ink-200 bg-white px-4 text-xs font-bold text-ink-800">
                  Showing {AGENT_LABEL[agentFilter]} · clear
                </button>
              )}
            </div>

            <div className="mt-5 space-y-4">
              {visible.length === 0 && (
                <div className="rounded-3xl border border-dashed border-ink-300 bg-white p-10 text-center text-sm text-ink-500">
                  {tab === 'pending' ? 'Nothing waiting. The agents have not found anything that needs a person.' : 'No decisions yet.'}
                </div>
              )}
              {visible.map(item => (
                <article key={item.id} className="rounded-3xl border border-ink-100 bg-white p-6">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
                    <span className={`rounded-full border px-2.5 py-0.5 uppercase ${SEVERITY_STYLE[item.severity]}`}>{item.severity}</span>
                    <span className="text-ink-500">{AGENT_LABEL[item.agent] ?? item.agent}</span>
                    <span className="text-ink-400">· seen {ago(item.last_seen_at, loadedAt)}</span>
                    {item.status !== 'pending' && <span className="text-ink-600">· {item.status}</span>}
                  </div>
                  <h2 className="serif m-0 mt-2 text-xl font-medium text-ink-900">{item.title}</h2>
                  <p className="m-0 mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-700">{item.summary}</p>
                  {item.recommendation && (
                    <p className="m-0 mt-3 rounded-2xl bg-paper p-3 text-xs font-semibold leading-relaxed text-ink-900">
                      Suggested next step: {item.recommendation}
                    </p>
                  )}
                  {typeof item.evidence?.draftGuestReply === 'string' && item.evidence.draftGuestReply && (
                    <details className="mt-3 text-xs text-ink-700">
                      <summary className="cursor-pointer font-bold">Draft reply to the guest (edit before sending)</summary>
                      <p className="mt-2 whitespace-pre-wrap rounded-2xl border border-ink-100 p-3">{String(item.evidence.draftGuestReply)}</p>
                    </details>
                  )}
                  {item.decision_note && <p className="m-0 mt-2 text-xs text-ink-500">Note: {item.decision_note}</p>}

                  {item.status === 'pending' && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {item.link_path && <Link href={item.link_path} className="primary-button min-h-[44px]">Open</Link>}
                      <button type="button" disabled={busyId === item.id} onClick={() => decide(item.id, 'approved')} className="min-h-[44px] rounded-full border border-ink-900 px-4 text-xs font-bold text-ink-900">
                        I&apos;m on it
                      </button>
                      <button type="button" disabled={busyId === item.id} onClick={() => decide(item.id, 'resolved', 'Handled by an administrator.')} className="min-h-[44px] rounded-full border border-ink-200 px-4 text-xs font-bold text-ink-800">
                        Done
                      </button>
                      <button type="button" onClick={() => { setDismissing(item.id); setNote(''); }} className="min-h-[44px] rounded-full px-4 text-xs font-bold text-ink-600 underline">
                        Not useful
                      </button>
                    </div>
                  )}
                  {dismissing === item.id && (
                    <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void decide(item.id, 'dismissed', note); }}>
                      <label className="sr-only" htmlFor={`note-${item.id}`}>Why is this not useful?</label>
                      <input id={`note-${item.id}`} value={note} onChange={e => setNote(e.target.value)} placeholder="Why? (e.g. already handled by phone)" className="min-h-[44px] flex-1 rounded-xl border border-ink-200 px-3 text-base" />
                      <button type="submit" disabled={busyId === item.id || note.trim().length < 5} className="primary-button min-h-[44px]">Dismiss</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
