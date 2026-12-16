import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  SYNC_MAX_PAGES,
  SYNC_PAGE_DELAY_MS,
  SYNC_PAGE_SIZE,
  SYNC_STALE_RUN_MINUTES,
  describeProviderFailure,
  listingsFromPayload,
  pageHasMore,
  providerMessage,
  toCacheRow,
  type CacheRow,
} from './logic.ts';

/**
 * Copies the provider's Lagos listings into HAMLET's own table (provider_listings).
 *
 * Gentle by design: one page at a time with a pause between pages, and it stops at the first
 * refusal. A run that cannot finish never deletes anything, so a provider outage or block leaves
 * the last good copy in place. Only a fully completed scan removes listings the provider dropped.
 * Called by the scheduled job (secret header); guests and visitors cannot reach it.
 */

/** Compare internal dispatch secrets without an early-exit string comparison. */
function timingSafeStringEqual(expected: string, supplied: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(expected);
  const right = encoder.encode(supplied);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const providerKey = Deno.env.get('RAYPROP_SANDBOX_API_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return json({ ok: false, error: 'not_configured' }, 503);

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Same caller check as the other scheduled jobs.
  const supplied = req.headers.get('x-hamlet-internal-secret')?.trim() ?? '';
  const expected = Deno.env.get('HAMLET_INTERNAL_DISPATCH_SECRET')?.trim() ?? '';
  let authorized = expected.length >= 32 && supplied.length >= 32 && timingSafeStringEqual(expected, supplied);
  if (!authorized && supplied.length >= 32) {
    const { data, error } = await db.rpc('verify_hamlet_email_dispatch_secret', { candidate_secret: supplied });
    authorized = !error && data === true;
  }
  if (!authorized) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!providerKey) return json({ ok: false, error: 'rate_provider_not_configured' }, 503);

  // Do not start a second scan while one is running.
  const recent = new Date(Date.now() - SYNC_STALE_RUN_MINUTES * 60_000).toISOString();
  const { data: running } = await db
    .from('provider_sync_runs')
    .select('id')
    .eq('provider', 'rayprop')
    .eq('status', 'running')
    .gt('started_at', recent)
    .limit(1);
  if (running && running.length > 0) return json({ ok: true, skipped: 'already_running' });

  const startedAt = new Date().toISOString();
  const { data: run, error: runError } = await db
    .from('provider_sync_runs')
    .insert({ provider: 'rayprop', started_at: startedAt })
    .select('id')
    .single();
  if (runError || !run) return json({ ok: false, error: 'could_not_start_run' }, 500);

  let pages = 0;
  let seen = 0;
  let position = 0;
  let complete = false;
  let failure: string | null = null;

  for (let page = 1; page <= SYNC_MAX_PAGES; page += 1) {
    const url = new URL('https://api.rayprop.io/functions/v1/complete-api/listings');
    url.searchParams.set('state', 'Lagos');
    url.searchParams.set('page', String(page));
    url.searchParams.set('limit', String(SYNC_PAGE_SIZE));

    let payload: unknown = null;
    try {
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { 'x-api-key': providerKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (!upstream.ok) {
        const errorBody = await upstream.json().catch(() => null);
        failure = describeProviderFailure(upstream.status, providerMessage(errorBody));
        break;
      }
      payload = await upstream.json().catch(() => null);
    } catch {
      failure = 'RayProp could not be reached.';
      break;
    }

    const listings = listingsFromPayload(payload);
    pages += 1;

    const rows: CacheRow[] = [];
    for (const raw of listings) {
      const row = toCacheRow(raw, position, startedAt);
      position += 1;
      if (row) rows.push(row);
    }
    if (rows.length > 0) {
      const { error } = await db.from('provider_listings').upsert(rows, { onConflict: 'provider,listing_id' });
      if (error) {
        failure = 'Could not save listings.';
        break;
      }
      seen += rows.length;
    }

    if (!pageHasMore(payload, listings.length, SYNC_PAGE_SIZE) || listings.length === 0) {
      complete = true;
      break;
    }
    await sleep(SYNC_PAGE_DELAY_MS);
  }

  // Only a fully finished scan may remove listings the provider no longer returns.
  let removed = 0;
  if (complete && !failure && seen > 0) {
    const { data: gone } = await db
      .from('provider_listings')
      .delete()
      .eq('provider', 'rayprop')
      .lt('seen_at', startedAt)
      .select('listing_id');
    removed = gone?.length ?? 0;
  }

  const status = complete && !failure ? 'complete' : seen > 0 ? 'partial' : 'failed';
  await db
    .from('provider_sync_runs')
    .update({
      status,
      finished_at: new Date().toISOString(),
      pages_read: pages,
      listings_seen: seen,
      error: failure ?? (!complete ? 'Stopped at the page limit before finishing.' : null),
    })
    .eq('id', run.id);

  return json({ ok: status !== 'failed', status, pages, listings: seen, removed, error: failure });
});
