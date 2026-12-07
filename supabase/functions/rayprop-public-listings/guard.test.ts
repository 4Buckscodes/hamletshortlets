import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TtlCache, clientKey, coalesce, createRateLimiter, stripInvisible } from './guard';

describe('TtlCache', () => {
  it('returns fresh entries, drops expired ones, and keeps stale copies for outages', () => {
    const cache = new TtlCache<string>(1000, 3);
    cache.set('a', 'one', 0);
    expect(cache.get('a', 500)).toBe('one');
    expect(cache.get('a', 1500)).toBeUndefined();
    expect(cache.getStale('a')).toBeUndefined(); // dropped by the failed get above
    cache.set('b', 'two', 0);
    expect(cache.getStale('b')).toBe('two');
  });

  it('evicts the oldest entry when full', () => {
    const cache = new TtlCache<number>(10_000, 2);
    cache.set('a', 1, 0);
    cache.set('b', 2, 0);
    cache.set('c', 3, 0);
    expect(cache.get('a', 1)).toBeUndefined();
    expect(cache.get('b', 1)).toBe(2);
    expect(cache.get('c', 1)).toBe(3);
  });
});

describe('createRateLimiter', () => {
  it('allows the limit, blocks the excess with a retry time, then resets', () => {
    const check = createRateLimiter({ limit: 3, windowMs: 60_000 });
    expect([1, 2, 3].map(() => check('ip', 0).allowed)).toEqual([true, true, true]);
    const blocked = check('ip', 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(50);
    expect(check('other', 10_000).allowed).toBe(true);
    expect(check('ip', 61_000).allowed).toBe(true);
  });

  it('cannot grow without bound', () => {
    const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3 });
    for (let i = 0; i < 20; i += 1) check(`ip-${i}`, 0);
    expect(check('fresh', 0).allowed).toBe(true);
  });
});

describe('coalesce', () => {
  it('shares one piece of work between simultaneous callers', async () => {
    const inflight = new Map<string, Promise<number>>();
    let calls = 0;
    const work = async () => {
      calls += 1;
      await new Promise(resolve => setTimeout(resolve, 5));
      return 42;
    };
    const results = await Promise.all([1, 2, 3].map(() => coalesce(inflight, 'k', work)));
    expect(results).toEqual([42, 42, 42]);
    expect(calls).toBe(1);
    expect(inflight.size).toBe(0);
  });
});

describe('clientKey', () => {
  it('prefers the proxy-provided address and falls back safely', () => {
    expect(clientKey(new Request('https://x.test', { headers: { 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' } }))).toBe('1.2.3.4');
    expect(clientKey(new Request('https://x.test', { headers: { 'x-forwarded-for': '5.6.7.8, 10.0.0.1' } }))).toBe('5.6.7.8');
    expect(clientKey(new Request('https://x.test'))).toBe('unknown');
  });
});

describe('stripInvisible', () => {
  it('removes hidden characters but keeps visible text, accents and spaces', () => {
    const marked = 'Studio Apa\u200B\u200C\u200Brtment in \u200BMende\uFEFF Mary\u202Eland \u{E0041}\u{E0042}';
    expect(stripInvisible(marked)).toBe('Studio Apartment in Mende Maryland ');
    expect(stripInvisible('Café Ikoyi — 2 bed')).toBe('Café Ikoyi — 2 bed');
    expect(stripInvisible('')).toBe('');
  });
});

describe('shared guard copies', () => {
  it('stay identical in every function that uses them', () => {
    const read = (dir: string, file = 'guard.ts') => readFileSync(resolve(process.cwd(), `supabase/functions/${dir}/${file}`), 'utf8');
    for (const dir of ['rayprop-availability', 'rayprop-sync']) {
      expect(read(dir)).toBe(read('rayprop-public-listings'));
    }
    expect(read('rayprop-sync', 'projection.ts')).toBe(read('rayprop-public-listings', 'projection.ts'));
  });
});
