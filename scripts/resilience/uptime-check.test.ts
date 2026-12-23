import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkSite } from './uptime-check.mjs';

type Answer = [status: number, body: string];
const up: Answer = [200, '<html></html>'];
const health = (status: string): Answer => [status === 'down' ? 503 : 200, JSON.stringify({ status })];

function site(answers: Record<string, Answer[]>) {
  const sleep = vi.fn(async () => {});
  const fetchImpl = vi.fn<typeof fetch>(async input => {
    const queue = answers[new URL(String(input)).pathname]!;
    const [status, body] = queue.length > 1 ? queue.shift()! : queue[0]!;
    return new Response(body, { status });
  });
  const run = () => checkSite({ baseUrl: 'https://site.example/', fetchImpl, sleep, log: () => {} });
  return { run, fetchImpl, sleep };
}

describe('uptime check', () => {
  it('is healthy when all three answer', async () => {
    const { run, fetchImpl, sleep } = site({ '/': [up], '/stays': [up], '/api/health': [health('healthy')] });
    expect(await run()).toBe('healthy');
    expect(fetchImpl.mock.calls.map(([url]) => url).sort()).toEqual([
      'https://site.example/', 'https://site.example/api/health', 'https://site.example/stays',
    ]);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('reports degraded without calling it down', async () => {
    const { run } = site({ '/': [up], '/stays': [up], '/api/health': [health('degraded')] });
    expect(await run()).toBe('degraded');
  });

  it.each([
    ['a page fails', { '/': [up], '/stays': [[500, '']] as Answer[], '/api/health': [health('healthy')] }],
    ['health says down', { '/': [up], '/stays': [up], '/api/health': [health('down')] }],
    ['health is not readable', { '/': [up], '/stays': [up], '/api/health': [up] }],
  ])('is down when %s, after three tries', async (_name, answers) => {
    const { run, fetchImpl, sleep } = site(answers);
    expect(await run()).toBe('down');
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('forgives a failure that clears on retry', async () => {
    const { run } = site({ '/': [[502, ''], [502, ''], up], '/stays': [up], '/api/health': [health('healthy')] });
    expect(await run()).toBe('healthy');
  });

  it('treats a request that cannot connect as down', async () => {
    const fetchImpl = vi.fn(async () => { throw new TypeError('fetch failed'); });
    expect(await checkSite({ fetchImpl, sleep: async () => {}, log: () => {} })).toBe('down');
  });

  describe('as a command', () => {
    let server: Server | undefined;
    afterEach(() => { server?.close(); });

    it('exits 0 for a degraded site and prints a warning', async () => {
      server = createServer((req, res) => res.end(req.url === '/api/health' ? '{"status":"degraded"}' : 'ok'));
      await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
      const child = spawn(process.execPath, [fileURLToPath(new URL('./uptime-check.mjs', import.meta.url))], {
        env: { ...process.env, GITHUB_OUTPUT: '', UPTIME_TARGET_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` },
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      let output = '';
      child.stdout!.on('data', chunk => { output += chunk; });
      const code = await new Promise(resolve => child.on('close', resolve));
      expect(code).toBe(0);
      expect(output).toContain('::warning::');
      expect(output).toContain('Result: degraded');
    });
  });
});
