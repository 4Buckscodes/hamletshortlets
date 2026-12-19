import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  calculateBookingCurrencyQuote,
  calculateGuestPricing,
  calculateInternationalStayQuote,
  resolveCheckoutStayAmountNgn,
  roundCurrencyMinor,
} from './pricing';
import { formatStayAmount } from './currency';
import type { ExchangeRateConfig } from './types';

/**
 * HAMLET adds no exchange-rate markup, margin, buffer or padding anywhere. These tests keep the
 * retired FX buffer retired: behaviourally (amounts never change with currency) and structurally
 * (no active code, configuration, prompt or documentation reintroduces it).
 */
const ROOT = path.resolve(__dirname, '../..');

const rate = (currency: 'USD' | 'GBP' | 'EUR', ngnPerUnit: number): ExchangeRateConfig => ({
  currency,
  currencyPair: `NGN/${currency}`,
  ngnPerUnit,
  source: 'test_reference',
  quoteTtlMinutes: 30,
  effectiveAt: '2026-12-19T00:00:00Z',
  isActive: true,
});

const NOW = new Date('2026-12-19T10:00:00Z');

describe('no FX markup in pricing, booking, payment and settlement amounts', () => {
  it.each([
    ['USD', 1_200],
    ['GBP', 1_713.4143],
    ['EUR', 1_442.8765],
  ] as const)('%s display equivalent is the NGN total divided by the rate, never more', (currency, ngnPerUnit) => {
    for (const owner of [50_000, 200_000, 1_234_567]) {
      const q = calculateBookingCurrencyQuote({
        ownerListedPriceNgn: owner,
        mandatoryChargesTotalNgn: 15_000,
        refundableDepositNgn: 100_000,
        quoteCurrency: currency,
        exchangeRateConfig: rate(currency, ngnPerUnit),
        now: NOW,
      });
      const domestic = calculateGuestPricing({
        accommodationSubtotal: owner,
        mandatoryCharges: [{ label: 'Cleaning', amount: 15_000 }],
      }).guestTotal;
      expect(q.ok).toBe(true);
      expect(q.settlementTotalNgn).toBe(domestic);
      // Exactly the conversion, to the cent: nothing added on top.
      expect(q.quotedStayTotalMinor).toBe(Math.round(roundCurrencyMinor(domestic / ngnPerUnit) * 100));
      // Converted back at the same rate it never exceeds the NGN amount by more than half a cent of rounding.
      expect((q.quotedStayTotalMinor / 100) * ngnPerUnit).toBeLessThanOrEqual(domestic + ngnPerUnit / 200);
      expect(q.quotedDepositMinor / 100).toBeCloseTo(100_000 / ngnPerUnit, 2);
      expect(q).not.toHaveProperty('internationalBufferMinor');
      expect(q).not.toHaveProperty('internationalBufferNgnEquiv');
    }
  });

  it('charges the same NGN amount whichever currency is displayed', () => {
    const base = calculateBookingCurrencyQuote({ ownerListedPriceNgn: 200_000, quoteCurrency: 'NGN', now: NOW });
    for (const currency of ['USD', 'GBP', 'EUR'] as const) {
      const q = calculateBookingCurrencyQuote({
        ownerListedPriceNgn: 200_000,
        quoteCurrency: currency,
        exchangeRateConfig: rate(currency, 1_500),
        now: NOW,
      });
      expect(q.settlementTotalNgn).toBe(base.settlementTotalNgn);
      expect(resolveCheckoutStayAmountNgn({ guestTotal: 240_000, settlementTotalNgn: q.settlementTotalNgn })).toBe(240_000);
    }
  });

  it('keeps partner commissions, owner proceeds and HAMLET allocation independent of currency', () => {
    const pricing = calculateGuestPricing({
      accommodationSubtotal: 200_000,
      hasClosingAgent: true,
      hasEligibleReferrer: true,
      closingAgentId: 'agent-1',
      directReferrerId: 'ref-1',
    });
    expect(pricing.allocation.closingAgentCommissionNgn).toBe(20_000);
    expect(pricing.allocation.directReferrerRewardNgn).toBe(5_000);
    expect(pricing.allocation.hamletAllocationNgn).toBe(10_000);
    expect(pricing.allocation.paymentReserveNgn).toBe(5_000);
    expect(pricing.guestTotal).toBe(240_000);
    // The allocation inputs contain no currency or rate at all, so no display currency can alter them.
    for (const currency of ['USD', 'GBP', 'EUR'] as const) {
      const quote = calculateBookingCurrencyQuote({
        ownerListedPriceNgn: 200_000,
        quoteCurrency: currency,
        exchangeRateConfig: rate(currency, 1_500),
        hasClosingAgent: true,
        hasQualifyingDirectReferrer: true,
        now: NOW,
      });
      expect(quote.settlementTotalNgn).toBe(pricing.guestTotal);
    }
  });

  it('never invents a rate: a missing, inactive or expired rate falls back to the unchanged NGN amount', () => {
    for (const rateConfig of [null, { ...rate('USD', 1_600), isActive: false }, { ...rate('USD', 1_600), expiresAt: '2026-12-01T00:00:00Z' }]) {
      const q = calculateInternationalStayQuote({ domesticGuestAmountNgn: 240_000, currency: 'USD', rateConfig, now: NOW });
      expect(q.ok).toBe(false);
      expect(q.currency).toBe('NGN');
      expect(q.quotedGuestTotal).toBe(240_000);
      expect(q.settlementTotalNgn).toBe(240_000);
    }
  });

  it('formats display amounts with no uplift', () => {
    expect(formatStayAmount(240_000, 'USD', { ngnPerUsd: 1_200 })).toBe('$200');
    expect(formatStayAmount(240_000, 'GBP', { ngnPerGbp: 2_000 })).toBe('£120');
    expect(formatStayAmount(240_000, 'EUR', { ngnPerEur: 1_200 })).toBe('€200');
  });

  it('refunds and settlements derive from NGN amounts only (no rate parameter exists)', () => {
    const src = readFileSync(path.join(ROOT, 'src/lib/pricing.ts'), 'utf8');
    for (const fn of ['calculateOwnerSettlement', 'reconcilePaymentReserve', 'calculateMarkupAllocation']) {
      const sig = src.slice(src.indexOf(`function ${fn}`), src.indexOf('{', src.indexOf(`function ${fn}`)));
      expect(sig).not.toMatch(/rate|currency|fx/i);
    }
  });
});

describe('retired FX buffer stays out of active code, configuration, prompts and documentation', () => {
  const SCAN_DIRS = ['app', 'src', 'components', 'supabase/functions', 'scripts', 'e2e', 'tests', 'docs'];
  const SCAN_FILES = [
    'README.md',
    'PRODUCT.md',
    'DESIGN.md',
    'MVP_SPECIFICATION.md',
    'NEXTJS_MOBILE_FIRST_REBUILD.md',
    '.env.example',
    'vercel.json',
    'next.config.ts',
    'package.json',
  ];
  const TEXT_EXT = /\.(ts|tsx|js|mjs|cjs|json|md|txt|sql|yml|yaml|css|html)$/;
  // The audit/ADR documents and the archive record the retirement itself; everything else must be clean.
  const EXEMPT = [
    'src/lib/fxBufferRetired.test.ts',
    'supabase/tests/fx_buffer_retirement.test.ts',
    'docs/FX_BUFFER_DECOMMISSION_AUDIT.md',
    'docs/adr/0001-retire-fx-buffer.md',
    'docs/archive/',
  ];

  const FORBIDDEN: Array<[string, RegExp]> = [
    ['"FX buffer"', /fx[\s_-]?buffer/i],
    ['INTERNATIONAL_CURRENCY_BUFFER', /INTERNATIONAL_CURRENCY_BUFFER/],
    ['internationalBuffer*', /internationalBuffer/],
    ['bufferRate / buffer_rate', /bufferRate|buffer_rate/],
    ['applyInternationalBuffer', /applyInternationalBuffer/],
    ['unbuffered', /unbuffered/i],
    ['10% currency/FX/exchange buffer', /10\s?%\s*(international|usd|fx|exchange|currency|stay)\s*(\/\s*\w+\s*)?(buffer|markup)/i],
    ['exchange / currency buffer', /(exchange|currency)[\s-]+(rate\s+)?buffer/i],
    ['FX margin / padding / multiplier', /\bfx[\s-](margin|padding|multiplier|markup)\b/i],
  ];
  // The superseded rules-version label may be *named* in documentation as history, never in code or config.
  const HISTORICAL_VERSION = /v2_20pct_markup_10pct_fx_buffer/g;
  // File names that record the retirement itself may be cited in documentation.
  const RETIREMENT_FILE_NAMES = /retire[-_]fx[-_]buffer|fxBufferRetired|fx_buffer_retirement|FX_BUFFER_DECOMMISSION_AUDIT/g;
  const readForScan = (f: string) => {
    const text = readFileSync(path.join(ROOT, f), 'utf8');
    return f.endsWith('.md') ? text.replace(HISTORICAL_VERSION, '').replace(RETIREMENT_FILE_NAMES, '') : text;
  };
  // The historical ledger entry type / legacy columns may be named only where they label or document
  // history, or where a test asserts their absence.
  const LEGACY_LEDGER_TYPE_ALLOWED = [
    'src/lib/types.ts',
    'src/legacy-pages/admin/Ledger.tsx',
    'supabase/functions/paystack-initialize/handler.test.ts',
    'docs/PRICING_AND_PAYMENT_CONTRACT.md',
    'docs/DATABASE_RELEASE_CHECKLIST.md',
    // Point-in-time record of the production constraint, which still allows the type for historical rows.
    'docs/production-readiness/MIGRATION_RECONCILIATION.md',
  ];

  function* walk(dir: string): Generator<string> {
    const abs = path.join(ROOT, dir);
    if (!existsSync(abs)) return;
    for (const name of readdirSync(abs)) {
      if (name === 'node_modules' || name === '.next' || name.startsWith('.git')) continue;
      const rel = path.posix.join(dir, name);
      const st = statSync(path.join(ROOT, rel));
      if (st.isDirectory()) yield* walk(rel);
      else if (TEXT_EXT.test(name)) yield rel;
    }
  }

  const files = [...SCAN_DIRS.flatMap(d => [...walk(d)]), ...SCAN_FILES.filter(f => existsSync(path.join(ROOT, f)))]
    .filter(f => !EXEMPT.some(e => f === e || f.startsWith(e)))
    // Binary-ish artefacts and image-processing buffers are unrelated.
    .filter(f => !/\.(png|jpg|svg|woff2?)$/.test(f));

  it('scans a meaningful number of files', () => {
    expect(files.length).toBeGreaterThan(150);
  });

  it.each(FORBIDDEN)('contains no %s', (_label, pattern) => {
    const offenders = files.filter(f => pattern.test(readForScan(f)));
    expect(offenders).toEqual([]);
  });

  it('does not reference the superseded v2 rules version outside documentation', () => {
    const offenders = files.filter(
      f => !f.endsWith('.md') && new RegExp(HISTORICAL_VERSION.source).test(readFileSync(path.join(ROOT, f), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('keeps the historical international_buffer ledger type confined to the ledger label and type union', () => {
    const offenders = files.filter(
      f => /international_buffer/.test(readFileSync(path.join(ROOT, f), 'utf8')) && !LEGACY_LEDGER_TYPE_ALLOWED.includes(f),
    );
    expect(offenders).toEqual([]);
  });
});
