// Pure reconciliation logic: no network, no filesystem, no clock (callers pass `now`).
// Provider-neutral: everything below the adapter works on the normalised shapes only.
// Money is compared in minor units (kobo). The HAMLET ledger stores whole Naira.

export const DEFAULT_GRACE_MINUTES = 60;

/** Ledger record types that mean "money taken from a guest against this provider reference". */
export const CHARGE_RECORD_TYPES = ['guest_charge', 'unapplied_payment'];
/** Ledger record types that mean "money sent back to a guest" (matched by booking, not reference). */
export const REFUND_RECORD_TYPES = ['refund', 'caution_refund'];

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

const ACTIONS = {
  paid_missing_from_ledger:
    'Confirm the charge in the provider dashboard, then re-send its webhook event from there so the signed, idempotent handler records it. Do not mark the booking paid by hand.',
  amount_mismatch:
    'Compare the provider charge with the ledger row and the booking total; record the outcome in the admin ledger. Contact finance before moving any money.',
  unsupported_currency:
    'HAMLET settles in NGN only. Check the charge in the provider dashboard and decide manually whether to refund it.',
  reference_on_multiple_bookings:
    'Find which booking the provider charge really belongs to and flag the other ledger row(s) with a note.',
  multiple_charges_for_booking:
    'Check whether the guest paid twice. If so, decide on a refund of the extra charge and record it after the transfer completes.',
  ledger_charge_not_at_provider:
    'Look the reference up in the provider dashboard (check account and live/test mode). If it does not exist there, hold payouts for this booking and investigate.',
  ledger_charge_without_reference:
    'A charge was entered without a provider reference. Verify it against a bank or provider statement.',
  refund_not_in_ledger:
    'Verify the refund or reversal in the provider dashboard, then record it through the admin refund workflow (or a ledger adjustment). Hold related payouts until recorded.',
  refund_in_progress:
    'Follow the refund in the provider dashboard and record it once it has completed. Act now if the provider says it needs attention.',
  unresolved_flagged_payment:
    'Review the flagged ledger row, decide (apply, refund or accept) and mark it reconciled with a note.',
  provider_fee_mismatch:
    'Compare with the provider settlement statement and adjust the ledger if the fee on record is wrong.',
};

function requireString(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${label}.`);
  return value.trim();
}

function requireInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid ${label}.`);
  return value;
}

function requireTime(value, label) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error(`Invalid ${label}.`);
  return new Date(ms).toISOString();
}

// ─── Paystack adapter ───────────────────────────────────────────────────────
// Another provider needs an object with the same three members. Only non-personal fields are
// copied out: customer and card data never leave this function.

const PAYSTACK_STATUSES = {
  success: 'success',
  reversed: 'reversed',
  'reversal pending': 'reversal_pending',
  reversal_pending: 'reversal_pending',
};

function paystackBookingId(metadata) {
  let meta = metadata;
  if (typeof meta === 'string') {
    try {
      meta = JSON.parse(meta);
    } catch {
      return null;
    }
  }
  if (!meta || typeof meta !== 'object') return null;
  // Same precedence as the webhook handler.
  for (const value of [meta.booking_id, meta.booking_reference]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

export const paystackAdapter = {
  name: 'Paystack',

  toTransaction(raw) {
    const status = PAYSTACK_STATUSES[String(raw?.status ?? '').toLowerCase()] ?? 'other';
    const reference = requireString(raw?.reference, 'transaction reference');
    const captured = status !== 'other';
    return {
      provider: 'Paystack',
      providerId: raw.id === undefined || raw.id === null ? null : String(raw.id),
      reference,
      amountMinor: requireInteger(raw.amount, 'transaction amount'),
      currency: requireString(raw.currency, 'transaction currency').toUpperCase(),
      status,
      // Failed and abandoned attempts carry no payment time and are never compared.
      paidAt: captured ? requireTime(raw.paid_at ?? raw.paidAt ?? raw.created_at ?? raw.createdAt, 'payment time') : null,
      bookingId: paystackBookingId(raw.metadata),
      feesMinor: raw.fees === undefined || raw.fees === null ? null : requireInteger(raw.fees, 'transaction fee'),
    };
  },

  toRefund(raw) {
    const transaction = raw?.transaction;
    const nested = transaction && typeof transaction === 'object' ? transaction : null;
    const reference = raw?.transaction_reference ?? nested?.reference;
    const transactionId = nested ? nested.id : transaction;
    return {
      provider: 'Paystack',
      reference: typeof reference === 'string' && reference.trim() ? reference.trim() : null,
      transactionId: transactionId === undefined || transactionId === null ? null : String(transactionId),
      amountMinor: requireInteger(raw?.amount, 'refund amount'),
      currency: String(raw?.currency ?? 'NGN').toUpperCase(),
      status: requireString(raw?.status, 'refund status').toLowerCase(),
      createdAt: requireTime(raw.createdAt ?? raw.created_at, 'refund time'),
    };
  },
};

// ─── Ledger ─────────────────────────────────────────────────────────────────

/**
 * Accepts the export as a bare array, or wrapped the way SQL editors download it
 * (`[{ "ledger": [...] }]` or `{ "ledger": [...] }`).
 */
export function parseLedgerExport(input) {
  let rows = input;
  if (Array.isArray(rows) && rows.length === 1 && rows[0] && 'ledger' in rows[0]) rows = rows[0].ledger;
  else if (rows && !Array.isArray(rows) && 'ledger' in rows) rows = rows.ledger;
  if (typeof rows === 'string') rows = JSON.parse(rows);
  if (!Array.isArray(rows)) throw new Error('Ledger export is not a JSON array.');

  return rows.map((row, index) => {
    const label = `ledger row ${index + 1}`;
    const ref = typeof row?.provider_reference === 'string' ? row.provider_reference.trim() : '';
    return {
      bookingId: requireString(row?.booking_id, `booking_id in ${label}`),
      bookingReference: row.booking_reference ?? null,
      recordType: requireString(row.record_type, `record_type in ${label}`),
      status: requireString(row.status, `status in ${label}`),
      amountMinor: requireInteger(row.amount_naira, `amount_naira in ${label}`) * 100,
      reference: ref || null,
      provider: row.provider ?? null,
      createdAt: requireTime(row.created_at, `created_at in ${label}`),
      exportedAt: row.exported_at ? requireTime(row.exported_at, `exported_at in ${label}`) : null,
    };
  });
}

// ─── Comparison ─────────────────────────────────────────────────────────────

/**
 * @param transactions normalised provider transactions. Should reach back before `from`, so ledger
 *                     rows just inside the window can still find their (earlier) provider charge.
 * @param refunds      normalised provider refunds (all of them, not only the window).
 * @param ledger       output of parseLedgerExport over the whole ledger (not windowed).
 */
export function reconcile({ provider, transactions, refunds, ledger, from, to, now, graceMinutes = DEFAULT_GRACE_MINUTES }) {
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  const exportTimes = ledger.map(r => (r.exportedAt ? Date.parse(r.exportedAt) : NaN)).filter(Number.isFinite);
  // A payment is only "due" in the ledger if it is older than the grace period at export time.
  const asOfMs = Math.min(Date.parse(now), ...exportTimes);
  const cutoffMs = asOfMs - graceMinutes * 60_000;
  const inWindow = iso => Date.parse(iso) >= fromMs && Date.parse(iso) <= toMs;
  const tooRecent = iso => Date.parse(iso) > cutoffMs;

  const findings = [];
  const deferred = new Set();
  const add = (type, severity, details) =>
    findings.push({
      type,
      severity,
      reference: null,
      bookingId: null,
      providerAmountMinor: null,
      ledgerAmountMinor: null,
      currency: 'NGN',
      ...details,
      action: ACTIONS[type],
    });

  // Provider metadata may carry either the booking id or the booking reference.
  const bookingAlias = new Map();
  for (const row of ledger) {
    if (row.bookingReference) bookingAlias.set(row.bookingReference, row.bookingId);
  }
  const bookingKey = id => (id ? bookingAlias.get(id) ?? id : null);

  // Rows written by another provider are not this run's business.
  const ours = ledger.filter(r => !r.provider || r.provider.toLowerCase() === provider.toLowerCase());
  const charges = ours.filter(r => CHARGE_RECORD_TYPES.includes(r.recordType));
  const chargesByRef = Map.groupBy(charges.filter(r => r.reference), r => r.reference);

  const captured = transactions.filter(t => t.status !== 'other');
  const txnByRef = new Map(captured.map(t => [t.reference, t]));
  const txnById = new Map(transactions.filter(t => t.providerId).map(t => [t.providerId, t]));
  const bookingOf = reference => chargesByRef.get(reference)?.[0].bookingId ?? bookingKey(txnByRef.get(reference)?.bookingId);

  // 1. Provider → ledger.
  for (const txn of captured) {
    if (!inWindow(txn.paidAt)) continue;
    const rows = chargesByRef.get(txn.reference) ?? [];
    const base = {
      reference: txn.reference,
      bookingId: bookingOf(txn.reference),
      providerAmountMinor: txn.amountMinor,
      currency: txn.currency,
    };
    if (rows.length === 0 && tooRecent(txn.paidAt)) {
      deferred.add(txn.reference);
      continue;
    }
    if (txn.currency !== 'NGN') add('unsupported_currency', rows.length ? 'high' : 'critical', base);
    if (rows.length === 0) {
      add('paid_missing_from_ledger', 'critical', base);
      continue;
    }
    const wrong = rows.find(r => r.amountMinor !== txn.amountMinor);
    if (wrong && txn.currency === 'NGN') {
      add('amount_mismatch', 'high', { ...base, ledgerAmountMinor: wrong.amountMinor });
    }
    // The fee line is only written when a booking is confirmed (not for short or unapplied payments).
    const confirmed = ours.some(
      r => r.reference === txn.reference && r.recordType === 'accommodation_revenue',
    );
    if (confirmed && txn.feesMinor !== null) {
      // The webhook rounds the fee to whole Naira.
      const expected = Math.round(txn.feesMinor / 100) * 100;
      const recorded = ours
        .filter(r => r.reference === txn.reference && r.recordType === 'provider_charge')
        .reduce((sum, r) => sum + r.amountMinor, 0);
      if (expected !== recorded) {
        add('provider_fee_mismatch', 'low', { ...base, providerAmountMinor: txn.feesMinor, ledgerAmountMinor: recorded });
      }
    }
  }

  // 2. Ledger → provider.
  for (const row of charges) {
    if (!inWindow(row.createdAt)) continue;
    const base = { reference: row.reference, bookingId: row.bookingId, ledgerAmountMinor: row.amountMinor };
    if (!row.reference) add('ledger_charge_without_reference', 'medium', base);
    else if (!txnByRef.has(row.reference)) add('ledger_charge_not_at_provider', 'high', base);
  }

  // 3. Ledger-wide checks: open items stay open however old they are.
  for (const [reference, rows] of chargesByRef) {
    const bookings = [...new Set(rows.map(r => r.bookingId))];
    if (bookings.length > 1) {
      for (const bookingId of bookings) {
        add('reference_on_multiple_bookings', 'high', { reference, bookingId });
      }
    }
  }
  for (const row of charges) {
    if (row.status === 'flagged' || row.status === 'pending') {
      add('unresolved_flagged_payment', 'high', {
        reference: row.reference,
        bookingId: row.bookingId,
        providerAmountMinor: txnByRef.get(row.reference)?.amountMinor ?? null,
        ledgerAmountMinor: row.amountMinor,
      });
    }
  }

  // 4. Refunds and reversals, per booking (ledger refund rows carry the transfer's own reference).
  const returned = new Map(); // provider reference → { processed, open, needsAttention, latest }
  const entry = reference => {
    if (!returned.has(reference)) returned.set(reference, { processed: 0, open: 0, needsAttention: false, latest: null });
    return returned.get(reference);
  };
  const touch = (e, iso) => {
    if (!e.latest || Date.parse(iso) > Date.parse(e.latest)) e.latest = iso;
  };
  for (const refund of refunds) {
    if (refund.status === 'failed') continue;
    const reference = refund.reference ?? txnById.get(refund.transactionId)?.reference;
    if (!reference) throw new Error('A provider refund could not be linked to its transaction.');
    const e = entry(reference);
    if (refund.status === 'processed') e.processed += refund.amountMinor;
    else {
      e.open += refund.amountMinor;
      if (refund.status === 'needs-attention') e.needsAttention = true;
    }
    touch(e, refund.createdAt);
  }
  for (const txn of captured) {
    // A reversal with no refund object: treat the whole charge as returned.
    if (txn.status === 'reversed' && !returned.has(txn.reference)) {
      const e = entry(txn.reference);
      e.processed = txn.amountMinor;
      touch(e, txn.paidAt);
    }
  }

  const byBooking = Map.groupBy(returned.keys(), reference => bookingOf(reference) ?? `ref:${reference}`);
  for (const [key, references] of byBooking) {
    const items = references.map(reference => ({ reference, ...returned.get(reference) }));
    if (!items.some(i => inWindow(i.latest))) continue;
    const bookingId = key.startsWith('ref:') ? null : key;
    const reference = references.join(', ');
    const processed = items.reduce((sum, i) => sum + i.processed, 0);
    const open = items.reduce((sum, i) => sum + i.open, 0);
    const recorded = ledger
      .filter(r => r.bookingId === bookingId && REFUND_RECORD_TYPES.includes(r.recordType))
      .reduce((sum, r) => sum + r.amountMinor, 0);
    if (items.some(i => tooRecent(i.latest))) {
      references.forEach(r => deferred.add(r));
      continue;
    }
    if (processed > recorded) {
      add('refund_not_in_ledger', 'high', { reference, bookingId, providerAmountMinor: processed, ledgerAmountMinor: recorded });
    }
    if (open > 0 && processed + open > recorded) {
      add('refund_in_progress', items.some(i => i.needsAttention) ? 'medium' : 'low', {
        reference,
        bookingId,
        providerAmountMinor: open,
        ledgerAmountMinor: recorded,
      });
    }
  }

  // 5. More than one live charge for one booking.
  const fullyReturned = reference => {
    const txn = txnByRef.get(reference);
    return txn !== undefined && (returned.get(reference)?.processed ?? 0) >= txn.amountMinor;
  };
  const perBooking = new Map();
  const note = (bookingId, reference, at) => {
    if (!bookingId || fullyReturned(reference)) return;
    if (!perBooking.has(bookingId)) perBooking.set(bookingId, new Map());
    const refs = perBooking.get(bookingId);
    if (!refs.has(reference) || inWindow(at)) refs.set(reference, at);
  };
  for (const txn of captured) {
    if (!tooRecent(txn.paidAt)) note(bookingOf(txn.reference), txn.reference, txn.paidAt);
  }
  // Only webhook-written rows name their provider; manual entries could repeat a charge under a bank reference.
  for (const row of charges) {
    if (row.reference && row.provider) note(row.bookingId, row.reference, row.createdAt);
  }
  for (const [bookingId, refs] of perBooking) {
    if (refs.size > 1 && [...refs.values()].some(inWindow)) {
      add('multiple_charges_for_booking', 'high', { reference: [...refs.keys()].sort().join(', '), bookingId });
    }
  }

  findings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.type.localeCompare(b.type) ||
      String(a.reference).localeCompare(String(b.reference)),
  );

  return {
    findings,
    summary: {
      provider,
      from: new Date(fromMs).toISOString(),
      to: new Date(toMs).toISOString(),
      graceMinutes,
      providerChargesChecked: captured.filter(t => inWindow(t.paidAt) && !deferred.has(t.reference)).length,
      ledgerChargesChecked: charges.filter(r => inWindow(r.createdAt)).length,
      deferredAsTooRecent: deferred.size,
    },
  };
}
