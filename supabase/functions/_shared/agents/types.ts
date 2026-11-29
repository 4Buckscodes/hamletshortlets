// Shared types for the HAMLET operations agents ("Agent Desk").
//
// Agents are pure functions: rows in -> suggestion drafts out. They never write
// to bookings, listings, payouts or refunds. The orchestrator persists drafts to
// public.agent_suggestions and an administrator decides what happens next.

export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
export type TargetType = 'property' | 'booking' | 'issue' | 'partner' | 'platform';

export type AgentName =
  | 'listing-verifier'
  | 'booking-watchdog'
  | 'settlement-reconciler'
  | 'partner-coach'
  | 'issue-triage'
  | 'ops-digest';

export interface SuggestionDraft {
  agent: AgentName;
  kind: string;
  severity: Severity;
  targetType: TargetType;
  targetId: string | null;
  title: string;
  summary: string;
  recommendation: string;
  evidence: Record<string, unknown>;
  linkPath: string | null;
  /** Stable per finding so re-runs refresh instead of duplicating. */
  dedupeKey: string;
}

export const SEVERITY_RANK: Record<Severity, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function maxSeverity(a: Severity, b: Severity): Severity {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

export function hoursBetween(from: string | Date, to: Date): number {
  return (to.getTime() - new Date(from).getTime()) / 3_600_000;
}

export function formatNgn(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}
