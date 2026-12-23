import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createExchangeRateReader } from './exchange-rates';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const row = (currency: string, ngn_per_unit: number | string, expires_at = '2026-12-25T06:00:00Z') => ({
  currency, ngn_per_unit, source: 'provider', effective_at: '2026-12-23T06:00:00Z', expires_at,
});
const answer = (rows: unknown, status = 200) => new Response(JSON.stringify(rows), { status });

function reader(fetcher: ReturnType<typeof vi.fn>, clock = { t: T0 }) {
  return createExchangeRateReader({
    fetch: fetcher as unknown as typeof fetch, supabaseUrl: 'https://db.test', publishableKey: 'public', now: () => clock.t,
  });
}

describe('exchange rates for display', () => {
  it('returns the real active rates and reads them once every ten minutes', async () => {
    const clock = { t: T0 };
    const fetcher = vi.fn(async () => answer([row('USD', '1398.1516'), row('GBP', 1746.3893), row('JPY', 9)]));
    const read = reader(fetcher, clock);
    const [first] = await Promise.all([read(), read()]);
    expect(first.map(r => [r.currency, r.ngnPerUnit])).toEqual([['USD', 1398.1516], ['GBP', 1746.3893]]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    clock.t += 11 * 60_000;
    await read();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('returns nothing rather than inventing a rate', async () => {
    expect(await reader(vi.fn(async () => { throw new Error('down'); }))()).toEqual([]);
    expect(await reader(vi.fn(async () => answer({ message: 'no' }, 500)))()).toEqual([]);
    expect(await reader(vi.fn(async () => answer([row('USD', 0), row('GBP', 'x'), row('EUR', 1467, '2026-12-23T11:59:00Z')])))()).toEqual([]);
    expect(await createExchangeRateReader({ fetch: vi.fn() as unknown as typeof fetch })()).toEqual([]);
  });

  it('keeps the last good rate through an outage, but not past its expiry', async () => {
    const clock = { t: T0 };
    const fetcher = vi.fn(async () => answer([], 503)).mockImplementationOnce(async () => answer([row('USD', 1398)]));
    const read = reader(fetcher, clock);
    await read();
    clock.t += 60 * 60_000;
    expect(await read()).toHaveLength(1);
    clock.t = Date.parse('2026-12-25T06:00:01Z');
    expect(await read()).toEqual([]);
  });

  it('keeps built-in rates out of guest prices', () => {
    const provider = readFileSync(join(__dirname, 'currency.tsx'), 'utf8').split('export function CurrencyProvider')[1];
    expect(provider).not.toMatch(/buildDefaultExchangeRates|DEFAULT_NGN_PER/);
  });
});
