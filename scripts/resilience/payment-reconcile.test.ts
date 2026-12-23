import { describe, expect, it } from 'vitest';
import { paystackList, run } from './payment-reconcile.mjs';
import { parseLedgerExport, paystackAdapter, reconcile } from './payment-reconcile-logic.mjs';

const NOW = '2026-12-20T12:00:00.000Z';
const FROM = '2026-12-01T00:00:00.000Z';
const TO = NOW;
const KEY = 'sk_live_unit_test_key';

type Raw = Record<string, unknown>;

const txn = (reference: string, extra: Raw = {}): Raw => ({
  id: reference,
  reference,
  amount: 24_000_000,
  currency: 'NGN',
  status: 'success',
  paid_at: '2026-12-10T10:00:00.000Z',
  fees: 200_000,
  metadata: { booking_id: 'b1', booking_reference: 'HML-1' },
  customer: { email: 'private.guest@example.test', first_name: 'Private' },
  authorization: { last4: '4081' },
  ...extra,
});

const row = (record_type: string, reference: string | null, amount_naira: number, extra: Raw = {}): Raw => ({
  booking_id: 'b1',
  booking_reference: 'HML-1',
  record_type,
  status: 'reconciled',
  amount_naira,
  provider_reference: reference,
  provider: 'Paystack',
  created_at: '2026-12-10T10:00:05.000Z',
  exported_at: NOW,
  ...extra,
});

/** The rows a confirmed webhook writes. */
const confirmed = (reference: string, extra: Raw = {}): Raw[] => [
  row('guest_charge', reference, 240_000, extra),
  row('accommodation_revenue', reference, 200_000, { status: 'recorded', ...extra }),
  row('provider_charge', reference, 2_000, { status: 'recorded', ...extra }),
];

const refund = (reference: string, extra: Raw = {}): Raw => ({
  id: `rf-${reference}`,
  transaction: 1,
  transaction_reference: reference,
  amount: 24_000_000,
  currency: 'NGN',
  status: 'processed',
  createdAt: '2026-12-12T10:00:00.000Z',
  ...extra,
});

function check(transactions: Raw[], ledger: Raw[], extra: Raw = {}, refunds: Raw[] = []) {
  return reconcile({
    provider: 'Paystack',
    transactions: transactions.map(paystackAdapter.toTransaction),
    refunds: refunds.map(paystackAdapter.toRefund),
    ledger: parseLedgerExport(ledger),
    from: FROM,
    to: TO,
    now: NOW,
    ...extra,
  });
}
const types = (result: ReturnType<typeof check>) => result.findings.map(f => f.type).sort();

describe('reconcile', () => {
  it('is clean when the ledger matches, comparing kobo with whole Naira', () => {
    const result = check([txn('A')], confirmed('A'));
    expect(result.findings).toEqual([]);
    expect(result.summary).toMatchObject({ providerChargesChecked: 1, ledgerChargesChecked: 1, deferredAsTooRecent: 0 });
  });

  it('reports a paid charge missing from the ledger as critical', () => {
    const [finding] = check([txn('LOST')], []).findings;
    expect(finding).toMatchObject({
      type: 'paid_missing_from_ledger',
      severity: 'critical',
      reference: 'LOST',
      bookingId: 'b1',
      providerAmountMinor: 24_000_000,
    });
    expect(finding.action).toMatch(/re-send/i);
  });

  it('does not count a fee or revenue row as the charge itself', () => {
    expect(types(check([txn('A')], [row('provider_charge', 'A', 2_000)]))).toContain('paid_missing_from_ledger');
  });

  it('ignores failed and abandoned attempts', () => {
    const attempts = [txn('F', { status: 'failed', paid_at: null }), txn('G', { status: 'abandoned', paid_at: null })];
    expect(check(attempts, []).findings).toEqual([]);
  });

  it('reports an amount mismatch, including a kobo-as-Naira mistake', () => {
    const result = check([txn('A')], [row('guest_charge', 'A', 24_000_000)]);
    expect(result.findings[0]).toMatchObject({ type: 'amount_mismatch', ledgerAmountMinor: 2_400_000_000 });
    expect(types(check([txn('A', { amount: 24_000_050 })], confirmed('A')))).toContain('amount_mismatch');
  });

  it('reports a non-NGN charge', () => {
    expect(types(check([txn('USD1', { currency: 'USD' })], []))).toEqual(['paid_missing_from_ledger', 'unsupported_currency']);
  });

  it('reports one reference on several bookings', () => {
    const result = check([txn('A')], [...confirmed('A'), row('guest_charge', 'A', 240_000, { booking_id: 'b2' })]);
    const hits = result.findings.filter(f => f.type === 'reference_on_multiple_bookings');
    expect(hits.map(f => f.bookingId).sort()).toEqual(['b1', 'b2']);
  });

  it('reports several charges for one booking, matching id and reference in metadata', () => {
    const second = txn('B', { metadata: JSON.stringify({ booking_reference: 'HML-1' }) });
    const result = check([txn('A'), second], [...confirmed('A'), row('unapplied_payment', 'B', 240_000, { status: 'flagged' })]);
    expect(types(result)).toEqual(['multiple_charges_for_booking', 'unresolved_flagged_payment']);
    expect(result.findings.find(f => f.type === 'multiple_charges_for_booking')?.reference).toBe('A, B');
  });

  it('does not report a duplicate once the extra charge is fully refunded and recorded', () => {
    const ledger = [
      ...confirmed('A'),
      row('unapplied_payment', 'B', 240_000),
      row('refund', 'BANK-1', 240_000, { provider: null }),
    ];
    expect(check([txn('A'), txn('B')], ledger, {}, [refund('B')]).findings).toEqual([]);
  });

  it('reports a ledger charge the provider does not have, and a charge without reference', () => {
    expect(types(check([], [row('guest_charge', 'GHOST', 1_000)]))).toEqual(['ledger_charge_not_at_provider']);
    expect(types(check([], [row('guest_charge', null, 1_000, { provider: null })]))).toEqual(['ledger_charge_without_reference']);
  });

  it("leaves another provider's rows alone", () => {
    expect(check([], [row('guest_charge', 'X', 1_000, { provider: 'Flutterwave' })]).findings).toEqual([]);
  });

  it('reports refunds and reversals missing from the ledger', () => {
    expect(types(check([txn('A')], confirmed('A'), {}, [refund('A')]))).toEqual(['refund_not_in_ledger']);
    expect(types(check([txn('A', { status: 'reversed' })], confirmed('A')))).toEqual(['refund_not_in_ledger']);
  });

  it('counts earlier refunds against the recorded total, per booking', () => {
    const ledger = [...confirmed('A'), row('refund', 'BANK-1', 100_000, { provider: null })];
    const earlier = refund('A', { amount: 10_000_000, createdAt: '2026-11-01T00:00:00Z' });
    const newer = refund('A', { id: 'rf2', amount: 5_000_000 });
    const result = check([txn('A')], ledger, {}, [earlier, newer]);
    expect(result.findings[0]).toMatchObject({
      type: 'refund_not_in_ledger',
      providerAmountMinor: 15_000_000,
      ledgerAmountMinor: 10_000_000,
    });
  });

  it('accepts a recorded caution refund and ignores failed refunds', () => {
    const ledger = [...confirmed('A'), row('caution_refund', 'T:caution_refund', 50_000)];
    expect(check([txn('A')], ledger, {}, [refund('A', { amount: 5_000_000 })]).findings).toEqual([]);
    expect(check([txn('A')], confirmed('A'), {}, [refund('A', { status: 'failed' })]).findings).toEqual([]);
  });

  it('reports refunds still in progress', () => {
    const result = check([txn('A')], confirmed('A'), {}, [refund('A', { status: 'needs-attention' })]);
    expect(result.findings[0]).toMatchObject({ type: 'refund_in_progress', severity: 'medium' });
  });

  it('keeps flagged rows open however old, until reconciled', () => {
    const old = { status: 'flagged', created_at: '2026-01-01T00:00:00Z' };
    const paid = [txn('A', { paid_at: '2026-01-01T00:00:00Z' })];
    expect(types(check(paid, [row('unapplied_payment', 'A', 240_000, old)]))).toEqual(['unresolved_flagged_payment']);
    expect(check(paid, [row('unapplied_payment', 'A', 240_000, { ...old, status: 'reconciled' })]).findings).toEqual([]);
  });

  it('reports a provider fee mismatch as low, after the webhook’s rounding', () => {
    expect(check([txn('A', { fees: 200_049 })], confirmed('A')).findings).toEqual([]);
    const [finding] = check([txn('A', { fees: 200_050 })], confirmed('A')).findings;
    expect(finding).toMatchObject({ type: 'provider_fee_mismatch', severity: 'low' });
  });

  it('does not expect a fee row for a payment that did not confirm a booking', () => {
    expect(check([txn('A')], [row('unapplied_payment', 'A', 240_000)]).findings).toEqual([]);
  });

  it('defers very recent payments for the grace period, then reports them', () => {
    const recent = txn('NEW', { paid_at: '2026-12-20T11:30:00.000Z' });
    const inside = check([recent], []);
    expect(inside.findings).toEqual([]);
    expect(inside.summary).toMatchObject({ deferredAsTooRecent: 1, providerChargesChecked: 0 });
    expect(types(check([recent], [], { graceMinutes: 29 }))).toEqual(['paid_missing_from_ledger']);
  });

  it('measures the grace period from when the ledger was exported', () => {
    const paid = txn('NEW', { paid_at: '2026-12-20T09:00:00.000Z' });
    const ledger = [row('guest_charge', 'OTHER', 1, { created_at: FROM, exported_at: '2026-12-20T09:05:00Z' })];
    expect(types(check([paid, txn('OTHER', { amount: 100 })], ledger))).not.toContain('paid_missing_from_ledger');
  });

  it('does not invent findings at the window edges', () => {
    // Paid just before the window, recorded just inside it.
    const straddling = check(
      [txn('EDGE', { paid_at: '2026-11-30T23:59:59Z' })],
      confirmed('EDGE', { created_at: '2026-12-01T00:00:10Z' }),
    );
    expect(straddling.findings).toEqual([]);
    // A ledger row from before the window is not expected in the provider fetch.
    expect(check([], confirmed('OLD', { created_at: '2026-11-30T23:59:59Z' })).findings).toEqual([]);
    // Unrecorded payments before the window belong to an earlier run.
    expect(check([txn('OLD', { paid_at: '2026-11-30T23:59:59Z' })], []).findings).toEqual([]);
    expect(types(check([txn('ON', { paid_at: FROM })], []))).toEqual(['paid_missing_from_ledger']);
  });

  it('accepts the export bare or wrapped, and rejects bad rows', () => {
    const rows = [row('guest_charge', 'A', 1)];
    for (const input of [rows, [{ ledger: rows }], { ledger: rows }]) {
      expect(parseLedgerExport(input)[0].amountMinor).toBe(100);
    }
    expect(() => parseLedgerExport([row('guest_charge', 'A', 1.5)])).toThrow(/amount_naira/);
    expect(() => parseLedgerExport({})).toThrow(/not a JSON array/);
  });
});

// ─── CLI ────────────────────────────────────────────────────────────────────

interface Call {
  url: URL;
  init: RequestInit;
}

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const page = (data: Raw[], pageCount = 1, total = data.length) =>
  reply({ status: true, data, meta: { total, pageCount } });

function fakeFetch(handler: (url: URL, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = async (input: string, init: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    return handler(url, calls.length);
  };
  return { calls, fetchImpl };
}

/** Serves the given transaction pages and no refunds. */
const provider = (pages: Raw[][], refunds: Raw[] = []) =>
  fakeFetch(url => {
    if (url.pathname === '/refund') return page(refunds);
    const n = Number(url.searchParams.get('page'));
    return page(pages[n - 1], pages.length, pages.flat().length);
  });

async function cli(
  fetchImpl: unknown,
  ledger: Raw[] = [],
  args: string[] = ['--from', '2026-12-01'],
  extra: Raw = {},
) {
  let out = '';
  let err = '';
  const files: Record<string, string> = { 'ledger.json': JSON.stringify(ledger), ...(extra.files as object) };
  const code = await run(['--ledger', 'ledger.json', ...args], {
    env: { PAYSTACK_SECRET_KEY: KEY },
    fetchImpl,
    sleep: async () => {},
    read: async (path: string) => {
      if (!(path in files)) throw new Error('ENOENT');
      return files[path];
    },
    now: () => new Date(NOW),
    stdout: (text: string) => (out += text),
    stderr: (text: string) => (err += text),
    ...extra,
  });
  return { code, out, err };
}

describe('command line', () => {
  it('exits 0 when clean and 1 with findings', async () => {
    expect((await cli(provider([[txn('A')]]).fetchImpl, confirmed('A'))).code).toBe(0);
    const bad = await cli(provider([[txn('A')]]).fetchImpl, []);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain('paid_missing_from_ledger');
  });

  it('only ever sends GET requests, to Paystack, with no body', async () => {
    const orphan = refund('A', { transaction_reference: undefined, transaction: 999 });
    const { calls, fetchImpl } = fakeFetch(url => {
      if (url.pathname === '/refund') return page([orphan]);
      if (url.pathname === '/transaction/999') return reply({ status: true, data: txn('ANCIENT') });
      return page([txn('A')]);
    });
    await cli(fetchImpl, confirmed('A'));
    expect(calls.map(c => c.url.pathname)).toEqual(['/transaction', '/refund', '/transaction/999']);
    for (const call of calls) {
      expect(call.init.method).toBe('GET');
      expect(call.init.body).toBeUndefined();
      expect(call.init.redirect).toBe('error');
      expect(call.url.origin).toBe('https://api.paystack.co');
    }
  });

  it('reads every page and looks back before --from', async () => {
    const { calls, fetchImpl } = provider([[txn('A')], [txn('B')], [txn('LAST', { metadata: {} })]]);
    const result = await cli(fetchImpl, []);
    expect(calls.filter(c => c.url.pathname === '/transaction').map(c => c.url.searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(calls[0].url.searchParams.get('from')).toBe('2026-11-24T00:00:00.000Z');
    expect(calls[0].url.searchParams.get('to')).toBe(NOW);
    expect(result.out).toContain('LAST');
  });

  it('follows cursor pagination', async () => {
    const { calls, fetchImpl } = fakeFetch((url, n) =>
      reply({ status: true, data: [txn(`C${n}`)], meta: { next: url.searchParams.get('next') ? null : 'cursor-2' } }),
    );
    const items = await paystackList('/transaction', {}, { key: KEY, fetchImpl });
    expect(items).toHaveLength(2);
    expect(calls[1].url.searchParams.get('next')).toBe('cursor-2');
  });

  it.each([
    ['a later page fails', (url: URL) => (url.searchParams.get('page') === '1' ? page([txn('A')], 2, 2) : reply({}, 500))],
    ['the refund list fails', (url: URL) => (url.pathname === '/refund' ? reply({}, 503) : page([txn('A')]))],
    ['records are fewer than the total', () => page([txn('A')], 1, 2)],
    ['a repeated page hides records', () => page([txn('A')], 2, 2)],
    ['there are no pagination details', () => reply({ status: true, data: [], meta: {} })],
    ['the body is not JSON', () => new Response('<html>', { status: 200 })],
    ['the body reports failure', () => reply({ status: false })],
    ['the key is refused', () => reply({ status: false }, 401)],
    ['the network fails', () => Promise.reject(new Error(`boom ${KEY}`))],
  ])('exits 2, never clean, when %s', async (_name, handler) => {
    const result = await cli(fakeFetch(handler).fetchImpl, confirmed('A'), ['--from', '2026-12-01', '--json']);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.out)).toMatchObject({ complete: false });
    expect(result.out + result.err).not.toContain(KEY);
    expect(result.out).not.toContain('findings');
  });

  it('retries 429 and 5xx a bounded number of times', async () => {
    const waits: number[] = [];
    const sleep = async (ms: number) => void waits.push(ms);
    const flaky = fakeFetch((url, n) => {
      if (n === 1) return reply({}, 429, { 'retry-after': '7' });
      if (n === 2) return reply({}, 502);
      return page(url.pathname === '/refund' ? [] : [txn('A')]);
    });
    expect((await cli(flaky.fetchImpl, confirmed('A'), ['--from', '2026-12-01'], { sleep })).code).toBe(0);
    expect(waits).toEqual([7000, 2000]);

    const down = fakeFetch(() => reply({}, 500));
    expect((await cli(down.fetchImpl)).code).toBe(2);
    expect(down.calls).toHaveLength(5);

    const forbidden = fakeFetch(() => reply({}, 403));
    await cli(forbidden.fetchImpl);
    expect(forbidden.calls).toHaveLength(1);
  });

  it('times out a hanging request', async () => {
    const hang = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)));
    const result = await cli(hang, [], ['--from', '2026-12-01'], { timeoutMs: 5 });
    expect(result.code).toBe(2);
    expect(result.err).toContain('timeout');
  });

  it('prints no personal data, card data or key', async () => {
    for (const args of [['--from', '2026-12-01'], ['--from', '2026-12-01', '--json']]) {
      const result = await cli(provider([[txn('A')]]).fetchImpl, [], args);
      expect(result.code).toBe(1);
      for (const secret of [KEY, 'private.guest', 'Private', '4081']) {
        expect(result.out + result.err).not.toContain(secret);
      }
    }
  });

  it('works offline from a provider file without a key', async () => {
    const extra = { env: {}, files: { 'p.json': JSON.stringify({ transactions: [txn('A')], refunds: [] }) } };
    const offline = () => Promise.reject(new Error('no network expected'));
    expect((await cli(offline, confirmed('A'), ['--provider-file', 'p.json'], extra)).code).toBe(0);
    const partial = { env: {}, files: { 'p.json': JSON.stringify({ transactions: [] }) } };
    expect((await cli(offline, [], ['--provider-file', 'p.json'], partial)).code).toBe(2);
  });

  it.each([
    ['no key', ['--from', '2026-12-01'], { env: {} }],
    ['unknown option', ['--fix'], {}],
    ['bad date', ['--from', 'yesterday'], {}],
    ['reversed window', ['--from', '2026-12-19', '--to', '2026-12-01'], {}],
    ['bad grace', ['--grace-minutes', 'soon'], {}],
    ['missing ledger file', ['--ledger', 'nope.json'], {}],
  ])('exits 2 on %s', async (_name, args, extra) => {
    expect((await cli(provider([[]]).fetchImpl, [], args, extra)).code).toBe(2);
  });

  it('refuses a stale ledger export unless the window ends before it', async () => {
    const stale = confirmed('A', { exported_at: '2026-12-15T00:00:00Z' });
    expect((await cli(provider([[txn('A')]]).fetchImpl, stale)).code).toBe(2);
    const bounded = ['--from', '2026-12-01', '--to', '2026-12-14'];
    expect((await cli(provider([[txn('A')]]).fetchImpl, stale, bounded)).code).toBe(0);
  });
});
