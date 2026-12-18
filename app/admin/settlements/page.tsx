'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { statusEntry } from '@/lib/statusLabels';
import { StatusPill } from '@/components/ui/StatusPill';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import {
  isCommissionPayoutType,
  isPayoutableLedgerType,
  PAYOUT_STATUS_OPTIONS,
  payoutBeneficiaryDescription,
} from '@/lib/payoutGovernance';
import {
  FocusedDrawer,
  FormField,
  FIELD_INPUT_CLASS,
} from '@/components/forms/ProgressiveFormPrimitives';
import { AdminNav } from '../admin-nav';

type LedgerEntry = {
  id: string;
  booking_id: string;
  record_type: string;
  beneficiary_user_id: string | null;
  bookings?: { reference?: string } | null;
  amount: number;
  status: string;
  payout_status: string | null;
  provider_reference: string | null;
  description: string | null;
  created_at: string;
  variance: number;
  note: string | null;
  operator_name: string;
};

type CautionEvidence = {
  path: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string;
  uploaded_at?: string;
  signed_url?: string;
};

type CautionRow = {
  id: string;
  booking_id: string;
  amount_ngn: number;
  bookings?: { reference?: string } | null;
  deducted_amount_ngn: number;
  refunded_amount_ngn: number;
  status: string;
  inspection_notes: string | null;
  collection_reference: string | null;
  refund_reference: string | null;
  decision_at: string | null;
  evidence: CautionEvidence[];
};

export default function AdminSettlementsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [cautions, setCautions] = useState<CautionRow[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);
  const [entryAction, setEntryAction] = useState<'reconcile' | 'payout'>('reconcile');
  const [ledgerStatus, setLedgerStatus] = useState('reconciled');
  const [ledgerNote, setLedgerNote] = useState('');
  const [nextPayoutStatus, setNextPayoutStatus] = useState('approved');
  const [payoutNote, setPayoutNote] = useState('');

  const [selectedCaution, setSelectedCaution] = useState<CautionRow | null>(null);
  const [cautionStatus, setCautionStatus] = useState('inspection_pending');
  const [refundReference, setRefundReference] = useState('');
  const [deductedNgn, setDeductedNgn] = useState(0);
  const [inspectionNote, setInspectionNote] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [cautionFilter, setCautionFilter] = useState('all');
  const [cautionSearch, setCautionSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedPayoutOptions = selectedEntry?.payout_status === 'paid'
    ? (['paid'] as const)
    : PAYOUT_STATUS_OPTIONS;

  const load = useCallback(async () => {
    if (!db) {
      setError('Admin ledger is not configured.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/settlements');
      return;
    }
    const { data: profile } = await db
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();
    if (profile?.role !== 'admin') {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);

    const [ledgerRes, cautionRes] = await Promise.all([
      db
        .from('booking_payment_records')
        .select(
          'id,booking_id,record_type,beneficiary_user_id,amount,status,payout_status,provider_reference,description,created_at,variance,note,operator_name,bookings(reference)',
        )
        .order('created_at', { ascending: false })
        .limit(100),
      db
        .from('booking_caution_deposits')
        .select(
          'id,booking_id,amount_ngn,deducted_amount_ngn,refunded_amount_ngn,status,inspection_notes,collection_reference,refund_reference,decision_at,evidence,bookings(reference)',
        )
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (!ledgerRes.error) {
      setEntries((ledgerRes.data || []) as LedgerEntry[]);
    }
    if (!cautionRes.error) {
      const rows = (cautionRes.data || []) as CautionRow[];
      const enriched = await Promise.all(rows.map(async row => {
        const evidence = await Promise.all((row.evidence || []).map(async item => {
          const { data } = await db.storage.from('caution-evidence').createSignedUrl(item.path, 3600);
          return { ...item, signed_url: data?.signedUrl };
        }));
        return { ...row, evidence };
      }));
      setCautions(enriched);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveEntryAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !selectedEntry) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (entryAction === 'reconcile') {
        const { error: rpcError } = await db.rpc('reconcile_booking_payment_record', {
          target_entry_id: selectedEntry.id,
          next_status: ledgerStatus,
          reconciliation_note: ledgerNote.trim(),
        });
        if (rpcError) throw new Error(rpcError.message);
        setNotice(`Ledger record ${selectedEntry.bookings?.reference || selectedEntry.booking_id} marked ${ledgerStatus}. Financial amounts were not changed.`);
      } else {
        const { error: rpcError } = await db.rpc('update_payout_status', {
          target_entry_id: selectedEntry.id,
          next_payout_status: nextPayoutStatus,
          payout_note: payoutNote.trim() || null,
        });
        if (rpcError) throw new Error(rpcError.message);
        setNotice(`Payout status updated to ${nextPayoutStatus}. Bank transfers remain a separate operation.`);
      }
      setSelectedEntry(null);
      setPayoutNote('');
      setLedgerNote('');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not update payout status.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveCautionTransition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !selectedCaution) return;
    setBusy(true);
    setError('');
    setNotice('');
    const uploadedPaths: string[] = [];
    try {
      const total = Number(selectedCaution.amount_ngn || 0);
      const isFinalRefund = ['partially_refunded', 'refund_completed'].includes(cautionStatus);
      const cleanDeduct = isFinalRefund
        ? Math.max(0, Math.min(total, Math.round(deductedNgn)))
        : Number(selectedCaution.deducted_amount_ngn || 0);
      const refunded = isFinalRefund ? Math.max(0, total - cleanDeduct) : Number(selectedCaution.refunded_amount_ngn || 0);
      if (cautionStatus === 'refund_completed' && cleanDeduct > 0) {
        throw new Error('A full refund cannot include a deduction. Choose partially refunded instead.');
      }
      if (cautionStatus === 'partially_refunded' && cleanDeduct <= 0) {
        throw new Error('Enter a documented deduction amount or choose full refund completed.');
      }
      if (isFinalRefund && !refundReference.trim()) {
        throw new Error('Enter the bank or payment reference before recording a completed caution refund.');
      }

      const { data: sessionData } = await db.auth.getSession();
      const actorId = sessionData.session?.user.id;
      if (!actorId) throw new Error('Your admin session has expired. Sign in again.');
      if (evidenceFiles.length + (selectedCaution.evidence?.length || 0) > 10) {
        throw new Error('A caution case can contain no more than 10 evidence files.');
      }
      const uploadedEvidence: CautionEvidence[] = [];
      for (const file of evidenceFiles) {
        if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
          throw new Error('Evidence must be a JPG, PNG, WEBP or PDF file.');
        }
        if (file.size < 1 || file.size > 8 * 1024 * 1024) {
          throw new Error('Each evidence file must be no larger than 8 MB.');
        }
        const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
        const path = `${selectedCaution.booking_id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await db.storage.from('caution-evidence').upload(path, file, {
          contentType: file.type,
          upsert: false,
        });
        if (uploadError) throw new Error(`Could not upload ${file.name}: ${uploadError.message}`);
        uploadedPaths.push(path);
        uploadedEvidence.push({
          path,
          file_name: file.name,
          content_type: file.type,
          size_bytes: file.size,
          uploaded_by: actorId,
          uploaded_at: new Date().toISOString(),
        });
      }
      const evidenceItems = [...(selectedCaution.evidence || []).map(item => ({ path: item.path, file_name: item.file_name, content_type: item.content_type, size_bytes: item.size_bytes, uploaded_by: item.uploaded_by, uploaded_at: item.uploaded_at })), ...uploadedEvidence];
      const { error: rpcError } = await db.rpc('transition_caution_deposit', {
        target_booking_id: selectedCaution.booking_id,
        next_status: cautionStatus,
        deducted_ngn: cleanDeduct,
        refunded_ngn: refunded,
        inspection_note: inspectionNote.trim() || 'Inspection recorded by operations.',
        deduction_note:
          cleanDeduct > 0 ? inspectionNote.trim() : null,
        refund_ref: refundReference.trim() || null,
        evidence_items: evidenceItems,
      });
      if (rpcError) throw new Error(rpcError.message);
      setNotice(`Caution deposit for ${selectedCaution.bookings?.reference || selectedCaution.booking_id} updated to ${cautionStatus}.`);
      setSelectedCaution(null);
      setEvidenceFiles([]);
      await load();
    } catch (caught) {
      if (uploadedPaths.length > 0) {
        // Only unlinked uploads may be deleted; once the metadata RPC commits, evidence is immutable.
        await db.storage.from('caution-evidence').remove(uploadedPaths).catch(() => undefined);
      }
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not update caution deposit.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Ledger, Settlements & Caution Deposits</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Financial reconciliation
            </h1>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-ink-600">
              Ledger status tracks reconciliation only — bank transfers run separately.
            </p>
          </div>
          {allowed && <AdminNav current="settlements" />}
        </div>

        {error && (
          <p className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
            {notice}
          </p>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading ledger…</p>
        ) : !allowed ? (
          <p className="mt-8 text-sm text-red-800">Administrator access required.</p>
        ) : (
          <div className="mt-8 space-y-8">
            <section className="rounded-3xl border border-ink-100 bg-white p-6">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Payment & payout ledger ({entries.length})
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-paper p-4"><p className="m-0 text-xs text-ink-600">Flagged / variance</p><strong className="mt-1 block text-xl font-semibold">{entries.filter(item => item.status === 'flagged' || Number(item.variance || 0) !== 0).length}</strong></div>
                <div className="rounded-2xl bg-paper p-4"><p className="m-0 text-xs text-ink-600">Pending payout records</p><strong className="mt-1 block text-xl font-semibold">{entries.filter(item => item.payout_status === 'pending').length}</strong></div>
                <div className="rounded-2xl bg-paper p-4"><p className="m-0 text-xs text-ink-600">Awaiting reconciliation</p><strong className="mt-1 block text-xl font-semibold">{entries.filter(item => item.status === 'flagged' || item.status === 'pending').length}</strong></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <input aria-label="Search ledger" value={ledgerSearch} onChange={e => setLedgerSearch(e.target.value)} placeholder="Search booking, provider reference or note" className={FIELD_INPUT_CLASS + ' min-w-[240px] flex-1'} />
                <select aria-label="Filter ledger" value={ledgerFilter} onChange={e => setLedgerFilter(e.target.value)} className={FIELD_INPUT_CLASS + ' sm:w-56'}>
                  <option value="all">All ledger records</option><option value="flagged">Flagged / variance</option><option value="pending">Pending payout</option><option value="paid">Paid</option><option value="reversed">Reversed</option>
                </select>
              </div>
              {entries.length > 0 ? (
                <div className="mt-4 divide-y divide-ink-100 text-xs">
                  {entries.filter(item => {
                    const query = ledgerSearch.trim().toLowerCase();
                    const matchesSearch = !query || [item.bookings?.reference, item.booking_id, item.provider_reference, item.description, item.note].some(value => String(value || '').toLowerCase().includes(query));
                    const matchesFilter = ledgerFilter === 'all' || (ledgerFilter === 'flagged' ? item.status === 'flagged' || Number(item.variance || 0) !== 0 : item.payout_status === ledgerFilter);
                    return matchesSearch && matchesFilter;
                  }).map(item => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <strong className="font-mono text-ink-900">
                          {item.bookings?.reference || item.booking_id}
                        </strong>{' '}
                        · <span className="capitalize">{(item.record_type || 'ledger entry').replace(/_/g, ' ')}</span>
                        <p className="m-0 mt-0.5 text-ink-500">
                          {item.description || 'Ledger entry'}
                          {isPayoutableLedgerType(item.record_type)
                            ? ` · Recipient: ${payoutBeneficiaryDescription(item.record_type)}${item.beneficiary_user_id ? ` (${item.beneficiary_user_id})` : isCommissionPayoutType(item.record_type) ? ' (missing; payout blocked)' : ''}`
                            : ''}
                          {item.provider_reference ? ` · Ref: ${item.provider_reference}` : ''}
                          {Number(item.variance || 0) !== 0 ? ` · Variance: ₦${Number(item.variance).toLocaleString('en-NG')}` : ''}
                          {item.note ? ` · ${item.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <strong className="font-mono text-sm text-ink-900">
                          ₦{Number(item.amount || 0).toLocaleString('en-NG')}
                        </strong>
                        <StatusPill tone={statusEntry(item.status).tone}>{statusEntry(item.status).label}</StatusPill>
                        {item.payout_status && item.payout_status !== 'not_applicable' && (
                          <StatusPill tone={statusEntry(item.payout_status).tone}>{`Payout: ${statusEntry(item.payout_status).label}`}</StatusPill>
                        )}
                        <button
                          type="button"
                          disabled={item.status === 'settled'}
                          title={item.status === 'settled' ? 'Settled ledger records are immutable' : undefined}
                          onClick={() => {
                            setSelectedEntry(item);
                            setEntryAction('reconcile');
                            setLedgerStatus(item.status === 'settled' ? 'reconciled' : item.status);
                            setLedgerNote('');
                          }}
                          className="secondary-button min-h-[36px] px-3 text-xs"
                        >
                          Reconcile record
                        </button>
                        {isPayoutableLedgerType(item.record_type) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEntry(item);
                              setEntryAction('payout');
                              setNextPayoutStatus(item.payout_status && (PAYOUT_STATUS_OPTIONS as readonly string[]).includes(item.payout_status)
                                ? item.payout_status
                                : 'pending');
                              setPayoutNote('');
                            }}
                            className="secondary-button min-h-[36px] px-3 text-xs"
                          >
                            Payout status
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-ink-500">
                  No payment ledger entries recorded yet.
                </p>
              )}
            </section>

            <section className="rounded-3xl border border-ink-100 bg-white p-6">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Refundable caution deposits ({cautions.length})
              </h2>
              <div className="mt-4 flex flex-wrap gap-3">
                <input aria-label="Search caution deposits" value={cautionSearch} onChange={e => setCautionSearch(e.target.value)} placeholder="Search booking or payment reference" className={FIELD_INPUT_CLASS + ' min-w-[220px] flex-1'} />
                <select aria-label="Filter caution deposits" value={cautionFilter} onChange={e => setCautionFilter(e.target.value)} className={FIELD_INPUT_CLASS + ' sm:w-56'}>
                  <option value="all">All deposit statuses</option><option value="due">Due</option><option value="received">Received</option><option value="inspection_pending">Inspection pending</option><option value="refund_approved">Refund approved</option><option value="disputed">Disputed</option><option value="partially_refunded">Partially refunded</option><option value="refund_completed">Refund completed</option>
                </select>
              </div>
              {cautions.length > 0 ? (
                <div className="mt-4 divide-y divide-ink-100 text-xs">
                  {cautions.filter(c => (cautionFilter === 'all' || c.status === cautionFilter) && (!cautionSearch.trim() || [c.bookings?.reference, c.booking_id, c.collection_reference, c.refund_reference].some(value => String(value || '').toLowerCase().includes(cautionSearch.trim().toLowerCase())))).map(c => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <strong className="font-mono text-ink-900">
                          {c.bookings?.reference || c.booking_id}
                        </strong>{' '}
                        · Deposit: ₦{Number(c.amount_ngn || 0).toLocaleString('en-NG')}
                        <p className="m-0 mt-0.5 text-ink-500">
                          Status: <strong>{statusEntry(c.status).label}</strong> · Deducted: ₦{Number(c.deducted_amount_ngn || 0).toLocaleString('en-NG')} · Refunded: ₦{Number(c.refunded_amount_ngn || 0).toLocaleString('en-NG')}
                          <br />Evidence: {c.evidence?.length || 0} file(s){c.refund_reference ? ` · Refund ref: ${c.refund_reference}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCaution(c);
                          setCautionStatus('inspection_pending');
                          setRefundReference('');
                          setDeductedNgn(Number(c.deducted_amount_ngn || 0));
                          setInspectionNote(c.inspection_notes || '');
                          setEvidenceFiles([]);
                        }}
                        className="secondary-button min-h-[36px] px-3 text-xs"
                      >
                        Inspect / release
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-ink-500">
                  No caution deposit records yet.
                </p>
              )}
            </section>
          </div>
        )}

        <FocusedDrawer
          error={error}
          open={Boolean(selectedEntry)}
          title={entryAction === 'reconcile' ? 'Reconcile payment ledger record' : 'Update beneficiary payout status'}
          subtitle={selectedEntry?.bookings?.reference || selectedEntry?.booking_id}
          onClose={() => setSelectedEntry(null)}
        >
          {selectedEntry && (
            <form onSubmit={saveEntryAction} className="space-y-4">
              {entryAction === 'reconcile' ? (
                <>
                  <FormField label="Ledger reconciliation status">
                    {fieldProps => <select {...fieldProps} value={ledgerStatus} onChange={e => setLedgerStatus(e.target.value)} className={FIELD_INPUT_CLASS}>
                      <option value="recorded">recorded</option><option value="pending">pending review</option><option value="flagged">flagged / investigate</option><option value="reconciled">reconciled</option>
                    </select>}
                  </FormField>
                  <FormField label="Reconciliation explanation / bank reference">
                    {fieldProps => <textarea {...fieldProps} required minLength={8} rows={3} value={ledgerNote} onChange={e => setLedgerNote(e.target.value)} placeholder="State what was checked and include the bank statement or provider reference…" className={`${FIELD_INPUT_CLASS} resize-y`} />}
                  </FormField>
                </>
              ) : (
                <>
                  <p className="text-xs text-ink-600">Payout status does not reconcile the payment itself. Only mark paid after the bank transfer has actually completed.</p>
                  {selectedEntry && (
                    <div className="rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs text-ink-700">
                      <p className="m-0">Expected recipient: {payoutBeneficiaryDescription(selectedEntry.record_type)}.</p>
                      {selectedEntry.beneficiary_user_id
                        ? <p className="m-0 mt-1 break-all font-mono">Beneficiary user ID: {selectedEntry.beneficiary_user_id}</p>
                        : isCommissionPayoutType(selectedEntry.record_type)
                          ? <p className="m-0 mt-1 text-red-700">No beneficiary is recorded; approval and payment will be blocked.</p>
                          : null}
                      {selectedEntry.payout_status === 'paid' && <p className="m-0 mt-1 font-semibold text-amber-800">Paid is terminal in this updater.</p>}
                    </div>
                  )}
                  <FormField label="Beneficiary payout status">
                    {fieldProps => <select
                      {...fieldProps}
                      value={nextPayoutStatus}
                      disabled={selectedEntry?.payout_status === 'paid'}
                      onChange={e => setNextPayoutStatus(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {selectedPayoutOptions.map(status => (
                        <option key={status} value={status}>
                          {status === 'approved' ? 'approved (eligible for bank payout)' : status === 'paid' ? 'paid (bank transfer completed)' : status === 'withheld' ? 'withheld (under dispute)' : status}
                        </option>
                      ))}
                    </select>}
                  </FormField>
                  <FormField label="Payout / bank reconciliation note" optional>
                    {fieldProps => <textarea {...fieldProps} rows={3} value={payoutNote} onChange={e => setPayoutNote(e.target.value)} placeholder="Bank batch ID or reconciliation note…" className={`${FIELD_INPUT_CLASS} resize-y`} />}
                  </FormField>
                </>
              )}
              <button type="submit" disabled={busy} className="primary-button min-h-[48px] w-full">
                {busy ? 'Saving…' : entryAction === 'reconcile' ? 'Save reconciliation status' : 'Save payout status'}
              </button>
            </form>
          )}
        </FocusedDrawer>

        <FocusedDrawer
          error={error}
          open={Boolean(selectedCaution)}
          title="Caution deposit inspection"
          subtitle={selectedCaution?.bookings?.reference || selectedCaution?.booking_id}
          onClose={() => setSelectedCaution(null)}
        >
          {selectedCaution && (
            <form onSubmit={saveCautionTransition} className="space-y-4">
              <FormField label="Next caution status">
                {fieldProps => (
                  <select
                    {...fieldProps}
                    value={cautionStatus}
                    onChange={e => setCautionStatus(e.target.value)}
                    className={FIELD_INPUT_CLASS}
                  >
                    <option value="inspection_pending">inspection pending</option>
                    <option value="refund_approved">refund approved (transfer not yet recorded)</option>
                    <option value="partially_refunded">partially refunded (record completed transfer)</option>
                    <option value="refund_completed">refund completed (record full transfer)</option>
                    <option value="disputed">disputed</option>
                  </select>
                )}
              </FormField>

              <FormField label="Documented deduction (NGN)">
                {fieldProps => (
                  <input
                    {...fieldProps}
                    type="number"
                    min={0}
                    max={selectedCaution.amount_ngn}
                    value={deductedNgn}
                    onChange={e => setDeductedNgn(Number(e.target.value))}
                    className={FIELD_INPUT_CLASS}
                  />
                )}
              </FormField>

              <FormField label="Bank / payment refund reference" optional>
                {fieldProps => (
                  <input
                    {...fieldProps}
                    value={refundReference}
                    onChange={e => setRefundReference(e.target.value)}
                    placeholder="Required for completed refund records"
                    className={FIELD_INPUT_CLASS}
                  />
                )}
              </FormField>

              {selectedCaution.evidence?.length > 0 && (
                <section className="rounded-xl border border-ink-100 p-3">
                  <p className="m-0 mb-2 text-sm font-semibold">Existing evidence ({selectedCaution.evidence.length})</p>
                  <ul className="m-0 list-disc space-y-1 pl-5 text-xs">
                    {selectedCaution.evidence.map(item => <li key={item.path}>{item.signed_url ? <a className="underline" href={item.signed_url} target="_blank" rel="noreferrer">{item.file_name}</a> : item.file_name} · {(item.size_bytes / 1024).toFixed(0)} KB</li>)}
                  </ul>
                </section>
              )}
              <FormField label="Add inspection evidence (JPG, PNG, WEBP or PDF; max 8 MB each)">
                {fieldProps => <input {...fieldProps} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={e => setEvidenceFiles(Array.from(e.target.files || []))} className={FIELD_INPUT_CLASS} />}
              </FormField>
              {evidenceFiles.length > 0 && <p className="m-0 text-xs text-ink-600">{evidenceFiles.length} new evidence file(s) selected. Existing files are retained.</p>}
              <FormField label="Inspection / deduction note">
                {fieldProps => (
                  <textarea
                    {...fieldProps}
                    required
                    minLength={6}
                    rows={3}
                    value={inspectionNote}
                    onChange={e => setInspectionNote(e.target.value)}
                    placeholder="Post-checkout inspection outcome…"
                    className={`${FIELD_INPUT_CLASS} resize-y`}
                  />
                )}
              </FormField>

              <button
                type="submit"
                disabled={busy}
                className="primary-button min-h-[48px] w-full"
              >
                {busy ? 'Uploading evidence & saving…' : 'Save caution decision'}
              </button>
            </form>
          )}
        </FocusedDrawer>
      </main>

      <SiteFooter />
    </div>
  );
}
