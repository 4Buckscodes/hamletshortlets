import { projectListing } from './projection.ts';

/** Pure helpers for the rayprop-sync function. */

export const SYNC_PAGE_SIZE = 100;
export const SYNC_MAX_PAGES = 40;
export const SYNC_PAGE_DELAY_MS = 800;
/** A run still marked "running" after this long is treated as dead, so a crash cannot block syncing. */
export const SYNC_STALE_RUN_MINUTES = 20;

export type CacheRow = {
  provider: 'rayprop';
  listing_id: string;
  position: number;
  state: string | null;
  city: string | null;
  neighborhood: string | null;
  bedrooms: number | null;
  summary: ReturnType<typeof projectListing>;
  seen_at: string;
};

/**
 * Turns one provider listing into a cache row. Returns null for anything HAMLET does not show:
 * listings with no id, and listings outside Lagos (HAMLET launches in Lagos only).
 */
/** Canonicalise common provider variants before applying HAMLET's Lagos-only launch filter. */
export function normalizeLagosState(value: string | undefined): string | null {
  const normalized = (value ?? '')
    .normalize('NFKC')
    .replace(/[\\u200B-\\u200D\\uFEFF]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, '')
    .replace(/\\s+state$/, '')
    .replace(/\\s+/g, ' ');
  return normalized === 'lagos' ? 'Lagos' : null;
}

export function toCacheRow(raw: unknown, position: number, seenAt: string): CacheRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const summary = projectListing(raw as Record<string, unknown>);
  const listingId = (summary.id || summary.unique_listing_id || '').trim().slice(0, 80);
  if (!listingId) return null;
  const canonicalState = normalizeLagosState(summary.state);
  if (!canonicalState) return null;
  return {
    provider: 'rayprop',
    listing_id: listingId,
    position,
    state: canonicalState,
    city: summary.city?.trim() || null,
    neighborhood: summary.neighborhood?.trim() || null,
    bedrooms: typeof summary.bedrooms === 'number' && Number.isFinite(summary.bedrooms) ? Math.trunc(summary.bedrooms) : null,
    summary,
    seen_at: seenAt,
  };
}

/** Whether the provider says another page exists. */
export function pageHasMore(payload: unknown, returned: number, pageSize: number): boolean {
  const meta = (payload as { meta?: { hasMore?: unknown } } | null)?.meta;
  if (meta?.hasMore === true) return true;
  if (meta?.hasMore === false) return false;
  return returned >= pageSize;
}

export function listingsFromPayload(payload: unknown): unknown[] {
  const body = (payload ?? {}) as { data?: unknown; listings?: unknown };
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.listings)) return body.listings;
  return [];
}

/** The provider's own error message (if it sent one), cleaned and shortened. Never includes keys. */
export function providerMessage(payload: unknown): string {
  const body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const nested = body.error && typeof body.error === 'object' ? (body.error as Record<string, unknown>).message : undefined;
  const raw = [nested, typeof body.error === 'string' ? body.error : undefined, body.message].find(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );
  if (!raw) return '';
  return Array.from(raw, char => (char.charCodeAt(0) < 32 ? ' ' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/** A short, safe description of why a provider page failed. */
export function describeProviderFailure(status: number, message = ''): string {
  const suffix = message ? ` Provider said: "${message}"` : '';
  if (status === 401 || status === 403) return `RayProp refused the request (${status}). The key may be blocked or rate-limited.${suffix}`;
  if (status === 429) return `RayProp rate-limited the request (429).${suffix}`;
  if (status >= 500) return `RayProp had a server error (${status}).${suffix}`;
  return `RayProp returned ${status}.${suffix}`;
}
