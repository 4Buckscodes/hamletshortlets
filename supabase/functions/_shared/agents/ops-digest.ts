import { type Severity, type SuggestionDraft, SEVERITY_RANK } from './types.ts';

export interface DigestInput {
  pending: Array<{ agent: string; severity: Severity; title: string; created_at: string }>;
  runs: Array<{ agent: string; status: string; started_at: string; error: string | null }>;
}

export const AGENT_STALE_HOURS = 6;

/** Builds the daily brief that ties all the agents together. */
export function buildDigest(input: DigestInput, now: Date, expectedAgents: string[]): SuggestionDraft {
  const bySeverity = new Map<Severity, number>();
  const byAgent = new Map<string, number>();
  for (const item of input.pending) {
    bySeverity.set(item.severity, (bySeverity.get(item.severity) ?? 0) + 1);
    byAgent.set(item.agent, (byAgent.get(item.agent) ?? 0) + 1);
  }
  const top = [...input.pending]
    .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.created_at.localeCompare(b.created_at))
    .slice(0, 5);

  // Agents that have not succeeded recently deserve attention too.
  const lastGood = new Map<string, string>();
  for (const run of input.runs.filter(r => r.status === 'succeeded')) {
    const seen = lastGood.get(run.agent);
    if (!seen || run.started_at > seen) lastGood.set(run.agent, run.started_at);
  }
  const unhealthy = expectedAgents.filter(agent => {
    const seen = lastGood.get(agent);
    return !seen || (now.getTime() - new Date(seen).getTime()) / 3_600_000 > AGENT_STALE_HOURS;
  });

  const lines = [
    `${input.pending.length} open suggestion(s): ` +
      (['critical', 'high', 'medium', 'low', 'info'] as Severity[])
        .filter(s => bySeverity.get(s))
        .map(s => `${bySeverity.get(s)} ${s}`)
        .join(', ') || 'nothing waiting.',
    ...top.map(item => `• [${item.severity}] ${item.title} (${item.agent})`),
  ];
  if (unhealthy.length) lines.push(`Agents without a recent successful run: ${unhealthy.join(', ')}.`);

  const critical = bySeverity.get('critical') ?? 0;
  return {
    agent: 'ops-digest',
    kind: 'daily_brief',
    severity: critical ? 'high' : unhealthy.length ? 'medium' : 'info',
    targetType: 'platform',
    targetId: null,
    title: `Operations brief for ${now.toISOString().slice(0, 10)}`,
    summary: lines.join('\n'),
    recommendation: critical
      ? 'Start with the critical items. They involve money, safety or guests who are about to leave.'
      : 'Work the queue from the top. Dismiss what is not useful so the agents learn what to stop flagging.',
    evidence: { bySeverity: Object.fromEntries(bySeverity), byAgent: Object.fromEntries(byAgent), unhealthy },
    linkPath: '/admin/agents',
    // One brief per day; refreshed on every run that day.
    dedupeKey: `brief:${now.toISOString().slice(0, 10)}`,
  };
}
