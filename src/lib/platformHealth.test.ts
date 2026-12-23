import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHealthChecker, runHealthChecks, type HealthDependencies } from './platformHealth';

type Answer = () => Promise<Response>;
const json = (body: unknown, status = 200): Answer => async () => new Response(JSON.stringify(body), { status });
const refuse: Answer = async () => { throw new Error('connect ECONNREFUSED secret-host.internal'); };
const hang: Answer = () => new Promise<Response>(() => {});

function setup({ rest = json([]), partner = json('ok') }: { rest?: Answer; partner?: Answer } = {}) {
  const fetchMock = vi.fn<typeof fetch>(input => (String(input).includes('/rest/v1/') ? rest() : partner()));
  const deps: HealthDependencies = {
    fetch: fetchMock,
    supabaseUrl: 'https://secret-host.internal/',
    publishableKey: 'secret-key',
    timeoutMs: 50,
  };
  return { deps, fetchMock };
}

afterEach(() => { vi.useRealTimers(); });

describe('platform health', () => {
  it('is healthy when listings are readable and the partner function answers; no listings is fine', async () => {
    const { deps } = setup({ rest: json([]) });
    const report = await runHealthChecks(deps);
    expect(report).toMatchObject({ ok: true, status: 'healthy' });
    expect(Object.values(report.checks).map(check => check.state)).toEqual(['ok', 'ok', 'ok']);
  });

  it('reads the public view anonymously and never asks the partner function for data', async () => {
    const { deps, fetchMock } = setup();
    await runHealthChecks(deps);
    const calls = fetchMock.mock.calls.map(([url, init]) => [String(url), init?.method ?? 'GET']);
    expect(calls).toHaveLength(2);
    expect(calls[0]![0]).toContain('https://secret-host.internal/rest/v1/public_properties?select=');
    expect(calls[0]![0]).toContain('limit=1');
    expect(calls[1]).toEqual(['https://secret-host.internal/functions/v1/rayprop-public-listings', 'OPTIONS']);
  });

  it.each([
    ['refuses the connection', refuse],
    ['hangs', hang],
    ['returns 500', json({}, 500)],
    ['is not deployed', json({}, 404)],
  ])('is degraded, not down, when the partner function %s', async (_name, partner) => {
    const report = await runHealthChecks(setup({ partner }).deps);
    expect(report).toMatchObject({ ok: true, status: 'degraded' });
    expect(report.checks.partner_catalogue.state).toBe('down');
    expect(report.checks.internal_listings.state).toBe('ok');
  });

  it.each([
    ['refuses the connection', refuse, 'down'],
    ['hangs', hang, 'down'],
    ['returns 500', json({ message: 'secret-detail' }, 500), 'down'],
    ['refuses the read', json({ message: 'permission denied' }, 401), 'ok'],
    ['answers with something that is not a list', json({ message: 'x' }), 'ok'],
    ['answers with a web page', async () => new Response('<html></html>'), 'ok'],
  ])('is down when the database %s', async (_name, rest, databaseState) => {
    const report = await runHealthChecks(setup({ rest }).deps);
    expect(report).toMatchObject({ ok: false, status: 'down' });
    expect(report.checks.internal_listings.state).toBe('down');
    expect(report.checks.database.state).toBe(databaseState);
    expect(JSON.stringify(report)).not.toMatch(/secret|permission|ECONN/);
  });

  it('is down when the site is not configured, without making any request', async () => {
    const { deps, fetchMock } = setup();
    const report = await runHealthChecks({ ...deps, publishableKey: undefined });
    expect(report.status).toBe('down');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gives up on a hung service within the time limit, running checks side by side', async () => {
    vi.useFakeTimers();
    const { deps } = setup({ rest: hang, partner: hang });
    const pending = runHealthChecks({ ...deps, timeoutMs: undefined });
    await vi.advanceTimersByTimeAsync(4000);
    expect((await pending).status).toBe('down');
  });

  it('shares one run between callers and keeps the answer for a minute', async () => {
    let clock = 1_000_000;
    const { deps, fetchMock } = setup({ rest: json({}, 500) });
    // A fresh Response per call, since a body can only be read once.
    const check = createHealthChecker({ ...deps, now: () => clock });
    const reports = await Promise.all(Array.from({ length: 20 }, () => check()));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Set(reports).size).toBe(1);
    clock += 59_999;
    await check();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    clock += 1;
    await check();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
