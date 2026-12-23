#!/usr/bin/env node
// READ-ONLY payment reconciliation. Sends GET requests to the provider and reads a ledger export;
// it writes nothing anywhere. See docs/resilience/PAYMENT_RECONCILIATION.md.
// Exit codes: 0 clean, 1 findings, 2 could not complete (never report "clean" on partial data).

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_GRACE_MINUTES, parseLedgerExport, paystackAdapter, reconcile } from './payment-reconcile-logic.mjs';

const API = 'https://api.paystack.co';
const PAGE_SIZE = 100;
const MAX_PAGES = 10_000;
const TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 5;
const DAY_MS = 86_400_000;
const DEFAULT_WINDOW_DAYS = 30;
/** Fetch charges this far before --from: a charge is created before it is paid and recorded. */
const LOOKBACK_DAYS = 7;
const MAX_EXPORT_AGE_MS = DAY_MS;

const USAGE = `Usage: node scripts/resilience/payment-reconcile.mjs --ledger export.json
  [--from 2026-01-01] [--to 2026-01-31] [--grace-minutes ${DEFAULT_GRACE_MINUTES}] [--provider-file file.json] [--json]
  PAYSTACK_SECRET_KEY must be set unless --provider-file is used.`;

const sleepFor = ms => new Promise(resolve => setTimeout(resolve, ms));

/** GET one Paystack URL with a timeout and bounded retry on 429, 5xx and network failure. */
export async function paystackGet(path, params, { key, fetchImpl, sleep = sleepFor, timeoutMs = TIMEOUT_MS }) {
  const url = new URL(path, API);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));

  let failure = 'no response';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let retryAfter = 0;
    try {
      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) {
        const body = await response.json();
        if (body?.status !== true) throw new Error('unsuccessful response body');
        return body;
      }
      failure = `HTTP ${response.status}`;
      if (response.status !== 429 && response.status < 500) break;
      retryAfter = Number(response.headers?.get('retry-after')) || 0;
    } catch (error) {
      // Error text from fetch is not repeated: it could echo request details.
      failure = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network or response error';
    }
    if (attempt < MAX_ATTEMPTS) await sleep(Math.min(60, Math.max(retryAfter, 2 ** (attempt - 1))) * 1000);
  }
  throw new Error(`Paystack GET ${url.pathname} failed (${failure}).`);
}

/** Every page of a list endpoint, or an error. Handles page-numbered and cursor responses. */
export async function paystackList(path, params, options) {
  const items = new Map();
  let expected = null;
  let query = { ...params, perPage: PAGE_SIZE, per_page: PAGE_SIZE, page: 1 };

  for (let request = 1; request <= MAX_PAGES; request += 1) {
    const body = await paystackGet(path, query, options);
    if (!Array.isArray(body.data) || !body.meta) throw new Error(`Paystack ${path} returned an unexpected shape.`);
    for (const item of body.data) {
      if (item?.id === undefined || item.id === null) throw new Error(`Paystack ${path} returned an item without an id.`);
      items.set(String(item.id), item);
    }
    const meta = body.meta;
    if (expected === null && Number.isFinite(Number(meta.total ?? NaN))) expected = Number(meta.total);

    let done;
    if (meta.pageCount !== undefined && meta.pageCount !== null) {
      const pageCount = Number(meta.pageCount);
      if (!Number.isInteger(pageCount)) throw new Error(`Paystack ${path} returned an unreadable page count.`);
      done = query.page >= pageCount;
      if (!done) query = { ...query, page: query.page + 1 };
    } else if (meta.next !== undefined) {
      done = !meta.next;
      if (!done) query = { ...query, use_cursor: true, next: meta.next };
    } else {
      throw new Error(`Paystack ${path} gave no pagination details, so completeness cannot be proven.`);
    }

    if (done) {
      if (expected !== null && items.size < expected) {
        throw new Error(`Paystack ${path} returned ${items.size} of ${expected} records.`);
      }
      return [...items.values()];
    }
  }
  throw new Error(`Paystack ${path} has too many pages; use a narrower window.`);
}

async function fetchFromPaystack({ from, now, options }) {
  const since = new Date(Date.parse(from) - LOOKBACK_DAYS * DAY_MS).toISOString();
  // No status filter: reversed charges must be seen too. `to` is fixed so pages do not shift.
  const transactions = (await paystackList('/transaction', { from: since, to: now }, options)).map(
    paystackAdapter.toTransaction,
  );
  // All refunds, so earlier partial refunds are counted against the ledger's total.
  const refunds = (await paystackList('/refund', { to: now }, options)).map(paystackAdapter.toRefund);

  // Refunds of charges older than the fetch window, when the refund does not name its reference.
  const known = new Set(transactions.map(t => t.providerId));
  for (const refund of refunds) {
    if (refund.reference || known.has(refund.transactionId)) continue;
    if (!/^\d+$/.test(refund.transactionId ?? '')) throw new Error('A provider refund names no transaction.');
    const body = await paystackGet(`/transaction/${refund.transactionId}`, {}, options);
    refund.reference = paystackAdapter.toTransaction(body.data).reference;
  }
  return { transactions, refunds };
}

function parseProviderFile(input) {
  if (!Array.isArray(input?.transactions) || !Array.isArray(input?.refunds)) {
    throw new Error('Provider file needs "transactions" and "refunds" arrays (raw Paystack objects).');
  }
  return {
    transactions: input.transactions.map(paystackAdapter.toTransaction),
    refunds: input.refunds.map(paystackAdapter.toRefund),
  };
}

function parseDate(value, label, endOfDay) {
  const text = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` : value;
  const ms = Date.parse(text);
  if (!Number.isFinite(ms)) throw new Error(`Invalid ${label} date.`);
  return ms;
}

async function readJson(read, path, label) {
  try {
    return JSON.parse(await read(path, 'utf8'));
  } catch {
    throw new Error(`Could not read the ${label} file as JSON.`);
  }
}

const naira = minor => (minor === null ? '-' : (minor / 100).toFixed(2));

function formatText({ summary, findings }, keyMode) {
  const lines = [
    `Payment reconciliation (${summary.provider}${keyMode ? `, ${keyMode} mode` : ''}) ${summary.from} to ${summary.to}`,
    `Checked ${summary.providerChargesChecked} provider charge(s) and ${summary.ledgerChargesChecked} ledger charge(s); grace ${summary.graceMinutes} min.`,
  ];
  if (summary.deferredAsTooRecent) {
    lines.push(`NOT YET CHECKED: ${summary.deferredAsTooRecent} very recent payment(s) or refund(s). Run again later.`);
  }
  for (const f of findings) {
    lines.push(
      '',
      `[${f.severity.toUpperCase()}] ${f.type}`,
      `  reference: ${f.reference ?? '-'}  booking: ${f.bookingId ?? '-'}`,
      `  provider: ${naira(f.providerAmountMinor)} ${f.currency}  ledger: ${naira(f.ledgerAmountMinor)} NGN`,
      `  action: ${f.action}`,
    );
  }
  lines.push('', findings.length ? `${findings.length} finding(s).` : 'Clean: no findings.');
  return `${lines.join('\n')}\n`;
}

export async function run(argv, deps = {}) {
  const {
    env = process.env,
    fetchImpl = globalThis.fetch,
    sleep = sleepFor,
    read = readFile,
    now = () => new Date(),
    stdout = text => process.stdout.write(text),
    stderr = text => process.stderr.write(text),
    timeoutMs = TIMEOUT_MS,
  } = deps;
  let json = argv.includes('--json');
  const key = env.PAYSTACK_SECRET_KEY?.trim();

  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        ledger: { type: 'string' },
        'provider-file': { type: 'string' },
        from: { type: 'string' },
        to: { type: 'string' },
        'grace-minutes': { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    });
    json = values.json ?? false;
    if (values.help) {
      stderr(`${USAGE}\n`);
      return 2;
    }
    if (!values.ledger) throw new Error(`--ledger is required.\n${USAGE}`);
    const graceMinutes = Number(values['grace-minutes'] ?? DEFAULT_GRACE_MINUTES);
    if (!Number.isFinite(graceMinutes) || graceMinutes < 0) throw new Error('Invalid --grace-minutes.');

    const nowDate = now();
    const nowMs = nowDate.getTime();
    let toMs = values.to ? Math.min(parseDate(values.to, '--to', true), nowMs) : nowMs;
    const ledger = parseLedgerExport(await readJson(read, values.ledger, 'ledger'));

    // A stale export must not produce a "clean" result for payments made after it was taken.
    const exportedAt = Math.min(...ledger.map(r => (r.exportedAt ? Date.parse(r.exportedAt) : Infinity)));
    if (Number.isFinite(exportedAt)) {
      if (nowMs - exportedAt > MAX_EXPORT_AGE_MS && (!values.to || toMs > exportedAt)) {
        throw new Error('The ledger export is more than 24 hours old. Export a fresh one, or set --to before it was taken.');
      }
      toMs = Math.min(toMs, exportedAt);
    }

    const fromMs = values.from ? parseDate(values.from, '--from', false) : toMs - DEFAULT_WINDOW_DAYS * DAY_MS;
    if (fromMs >= toMs) throw new Error('--from must be earlier than --to (and the ledger export).');
    const from = new Date(fromMs).toISOString();

    let data;
    let keyMode = null;
    if (values['provider-file']) {
      data = parseProviderFile(await readJson(read, values['provider-file'], 'provider'));
    } else {
      if (!key) throw new Error('PAYSTACK_SECRET_KEY is not set (or use --provider-file).');
      keyMode = key.startsWith('sk_live_') ? 'live' : key.startsWith('sk_test_') ? 'TEST' : null;
      data = await fetchFromPaystack({ from, now: nowDate.toISOString(), options: { key, fetchImpl, sleep, timeoutMs } });
    }

    const result = reconcile({
      provider: paystackAdapter.name,
      ...data,
      ledger,
      from,
      to: new Date(toMs).toISOString(),
      now: nowDate.toISOString(),
      graceMinutes,
    });
    stdout(json ? `${JSON.stringify({ complete: true, keyMode, ...result }, null, 2)}\n` : formatText(result, keyMode));
    return result.findings.length ? 1 : 0;
  } catch (error) {
    let message = error instanceof Error ? error.message : 'Unknown error.';
    if (key) message = message.replaceAll(key, '[key]');
    if (json) stdout(`${JSON.stringify({ complete: false, error: message }, null, 2)}\n`);
    stderr(`Reconciliation could NOT be completed: ${message}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2));
}
