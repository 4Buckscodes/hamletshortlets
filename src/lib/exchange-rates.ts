import type { ExchangeRateConfig } from './types';

const KEEP_MS = 10 * 60_000;
const TIMEOUT_MS = 2_000;

function usable(rate: ExchangeRateConfig, now: number): boolean {
  return (
    rate.isActive &&
    Number.isFinite(rate.ngnPerUnit) &&
    rate.ngnPerUnit > 0 &&
    (!rate.expiresAt || new Date(rate.expiresAt).getTime() > now)
  );
}

/**
 * Reads the active reference rates for display, keeping them for ten minutes. Returns an empty list when there is no
 * usable rate, so prices stay in naira: a rate is never invented. A failed read keeps the last good rates until they
 * expire. Never throws.
 */
export function createExchangeRateReader({
  fetch: fetcher,
  supabaseUrl,
  publishableKey,
  now = Date.now,
}: {
  fetch: typeof fetch;
  supabaseUrl?: string;
  publishableKey?: string;
  now?: () => number;
}): () => Promise<ExchangeRateConfig[]> {
  let kept: ExchangeRateConfig[] = [];
  let readAt = -Infinity;
  let pending: Promise<void> | null = null;

  async function read(): Promise<void> {
    try {
      const response = await fetcher(
        `${supabaseUrl}/rest/v1/currency_exchange_rates?select=currency,ngn_per_unit,source,effective_at,expires_at&is_active=eq.true`,
        { headers: { apikey: publishableKey ?? '' }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      if (!response.ok) return;
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) return;
      kept = rows
        .filter(row => row?.currency === 'USD' || row?.currency === 'GBP' || row?.currency === 'EUR')
        .map(row => ({
          currency: row.currency,
          currencyPair: `NGN/${row.currency}`,
          ngnPerUnit: Number(row.ngn_per_unit),
          source: String(row.source || 'supabase_currency_exchange_rates'),
          quoteTtlMinutes: 30,
          effectiveAt: row.effective_at ? String(row.effective_at) : undefined,
          expiresAt: row.expires_at ? String(row.expires_at) : null,
          isActive: true,
        }));
      readAt = now();
    } catch {
      // Slow or unreachable: keep the last good rates.
    }
  }

  return async () => {
    if (!supabaseUrl || !publishableKey) return [];
    if (now() - readAt > KEEP_MS) {
      pending ??= read().finally(() => {
        pending = null;
      });
      await pending;
    }
    return kept.filter(rate => usable(rate, now()));
  };
}
