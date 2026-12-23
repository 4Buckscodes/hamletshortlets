import { PUBLIC_VIEW_SELECT } from './next-supabase';

/**
 * Overall site health, for uptime checks.
 *
 *  - database: did the database API answer at all?
 *  - internal_listings: can an anonymous visitor read HAMLET's own listings, with the columns the
 *    site asks for? An empty list is fine; only a failed read counts.
 *  - partner_catalogue: is the partner catalogue function answering? This is a pre-flight (OPTIONS)
 *    request on purpose: the function replies before doing any work, so the check can never use
 *    up the partner provider's metered allowance. It does not prove that partner data is fresh.
 *
 * Only a state and a time are reported for each check, never an error message or an address.
 */

export type CheckState = 'ok' | 'down';
export type HealthStatus = 'healthy' | 'degraded' | 'down';
export interface Check { state: CheckState; latencyMs: number }
export interface HealthReport {
  ok: boolean;
  status: HealthStatus;
  checks: { database: Check; internal_listings: Check; partner_catalogue: Check };
  checkedAt: string;
}

export interface HealthDependencies {
  fetch: typeof fetch;
  supabaseUrl: string | undefined;
  publishableKey: string | undefined;
  now?: () => number;
  timeoutMs?: number;
  cacheTtlMs?: number;
}

const TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 60_000;

/** Ends at the time limit even if the request ignores its abort signal or the body never arrives. */
async function withTimeout<T>(timeoutMs: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timeout'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([work(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

export async function runHealthChecks(deps: HealthDependencies): Promise<HealthReport> {
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
  const base = deps.supabaseUrl?.trim().replace(/\/$/, '');
  const key = deps.publishableKey?.trim();
  const headers: Record<string, string> = key ? { apikey: key, Authorization: `Bearer ${key}` } : {};
  const state = (ok: boolean): CheckState => (ok ? 'ok' : 'down');

  async function listings() {
    const started = now();
    let answered = false;
    let readable = false;
    if (base && key) {
      try {
        await withTimeout(timeoutMs, async signal => {
          const query = `select=${PUBLIC_VIEW_SELECT}&status=eq.approved&limit=1`;
          const response = await deps.fetch(`${base}/rest/v1/public_properties?${query}`, { headers, cache: 'no-store', signal });
          answered = response.status < 500;
          readable = response.ok && Array.isArray(await response.json());
        });
      } catch {
        // Reported through the states below.
      }
    }
    const latencyMs = now() - started;
    return {
      database: { state: state(answered), latencyMs },
      internal_listings: { state: state(readable), latencyMs },
    };
  }

  async function partner(): Promise<Check> {
    const started = now();
    let ok = false;
    if (base && key) {
      try {
        ok = await withTimeout(timeoutMs, async signal => {
          const response = await deps.fetch(`${base}/functions/v1/rayprop-public-listings`, { method: 'OPTIONS', headers, cache: 'no-store', signal });
          return response.ok;
        });
      } catch {
        ok = false;
      }
    }
    return { state: state(ok), latencyMs: now() - started };
  }

  const [own, partnerCatalogue] = await Promise.all([listings(), partner()]);
  const down = own.database.state === 'down' || own.internal_listings.state === 'down';
  const status: HealthStatus = down ? 'down' : partnerCatalogue.state === 'down' ? 'degraded' : 'healthy';
  return {
    ok: !down,
    status,
    checks: { ...own, partner_catalogue: partnerCatalogue },
    checkedAt: new Date(now()).toISOString(),
  };
}

/**
 * Keeps each answer for a minute and lets simultaneous callers share one run, so this public
 * address cannot be used to hammer the database.
 */
export function createHealthChecker(deps: HealthDependencies): () => Promise<HealthReport> {
  const now = deps.now ?? Date.now;
  const ttl = deps.cacheTtlMs ?? CACHE_TTL_MS;
  let cached: { at: number; report: HealthReport } | null = null;
  let inFlight: Promise<HealthReport> | null = null;

  return async function check() {
    if (cached && now() - cached.at < ttl) return cached.report;
    inFlight ??= runHealthChecks(deps)
      .then(report => {
        cached = { at: now(), report };
        return report;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
