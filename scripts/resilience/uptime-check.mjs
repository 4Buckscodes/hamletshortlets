/**
 * Is the public site up? Requests the home page, /stays and /api/health of UPTIME_TARGET_URL.
 *
 * Exit code 1 means down. "degraded" (our own listings work, the partner catalogue does not) warns
 * and exits 0. Every request gets two retries before it counts as failed. Output is public in CI
 * logs, so only paths, HTTP codes and the overall state are printed.
 */
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DEFAULT_TARGET = 'https://hamlet.rest';
const PATHS = ['/', '/stays', '/api/health'];
const RETRIES = 2;
const RETRY_DELAY_MS = 20_000;
const TIMEOUT_MS = 30_000;

async function probe(url, path, fetchImpl, timeoutMs) {
  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': 'hamlet-uptime-check', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    if (response.status !== 200) return { state: 'down', note: `HTTP ${response.status}` };
    if (path !== '/api/health') return { state: 'healthy', note: 'HTTP 200' };
    const { status } = JSON.parse(body);
    if (status !== 'healthy' && status !== 'degraded') return { state: 'down', note: 'unexpected health answer' };
    return { state: status, note: `HTTP 200, ${status}` };
  } catch {
    return { state: 'down', note: 'no usable answer' };
  }
}

export async function checkSite({
  baseUrl = DEFAULT_TARGET,
  fetchImpl = fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  log = console.log,
  timeoutMs = TIMEOUT_MS,
} = {}) {
  const base = baseUrl.replace(/\/+$/, '');
  const results = await Promise.all(PATHS.map(async path => {
    let result;
    for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
      if (attempt > 0) await sleep(RETRY_DELAY_MS);
      result = await probe(`${base}${path}`, path, fetchImpl, timeoutMs);
      if (result.state !== 'down') break;
    }
    return { path, ...result };
  }));
  for (const { path, state, note } of results) log(`${path}: ${state} (${note})`);
  if (results.some(result => result.state === 'down')) return 'down';
  return results.some(result => result.state === 'degraded') ? 'degraded' : 'healthy';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = await checkSite({ baseUrl: process.env.UPTIME_TARGET_URL?.trim() || DEFAULT_TARGET });
  if (state === 'degraded') console.log('::warning::Site is up but degraded: the partner catalogue check is failing.');
  if (state === 'down') console.log('::error::Site is down.');
  console.log(`Result: ${state}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `state=${state}\n`);
  process.exitCode = state === 'down' ? 1 : 0;
}
