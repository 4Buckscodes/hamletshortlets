import { ALL_AGENTS, runAgents, type AgentDb } from '../_shared/agents/orchestrator.ts';
import type { LlmConfig } from '../_shared/agents/llm.ts';
import type { AgentName } from '../_shared/agents/types.ts';

export interface AgentsRunDeps {
  internalDispatchSecret: string | undefined;
  verifyVaultDispatchSecret?: (candidate: string) => Promise<boolean>;
  db: AgentDb | null;
  llm?: LlmConfig;
  now?: () => Date;
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

function constantTimeEqual(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i += 1) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Same shared-secret scheme as the email dispatchers. Fails closed. */
export async function handleAgentsRun(req: Request, deps: AgentsRunDeps): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const candidate = req.headers.get('x-hamlet-internal-secret')?.trim() ?? '';
  const envSecret = deps.internalDispatchSecret?.trim() ?? '';
  const authorised =
    candidate.length > 0 &&
    ((envSecret.length >= 32 && constantTimeEqual(candidate, envSecret)) ||
      (deps.verifyVaultDispatchSecret ? await deps.verifyVaultDispatchSecret(candidate) : false));
  if (!authorised) return json({ error: 'Unauthorized.' }, 401);
  if (!deps.db) return json({ error: 'Database is not configured.' }, 503);

  let body: { agents?: unknown } = {};
  try { body = await req.json(); } catch { /* an empty body means "run everything" */ }
  const requested = Array.isArray(body.agents)
    ? body.agents.filter((a): a is AgentName => typeof a === 'string' && (ALL_AGENTS as string[]).includes(a))
    : undefined;

  const results = await runAgents(deps.db, { agents: requested, now: deps.now?.(), llm: deps.llm });
  const failed = results.filter(r => r.status === 'failed').length;
  return json({ ok: failed === 0, results }, failed === results.length && results.length > 0 ? 500 : 200);
}
