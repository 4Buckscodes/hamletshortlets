'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { statusEntry } from '@/lib/statusLabels';
import { StatusPill } from '@/components/ui/StatusPill';
import {
  getBrowserSupabase,
  triggerBookingNotificationDispatchBestEffort,
} from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import {
  FocusedDrawer,
  FormField,
  FIELD_INPUT_CLASS,
} from '@/components/forms/ProgressiveFormPrimitives';
import { AdminNav } from '../admin-nav';

type AdminBooking = {
  id: string;
  reference: string;
  property_id: string;
  booking_source?: 'hamlet' | 'external';
  provider?: string;
  provider_listing_id?: string;
  availability_status?: string;
  check_in: string;
  check_out: string;
  guest_count: number;
  accommodation_subtotal: number;
  guest_total: number;
  refundable_deposit: number;
  status: string;
  refund_status: string;
  payment_reference: string | null;
  special_requests?: string | null;
  created_at: string;
  properties?: { title?: string; area?: string } | null;
  profiles?: { full_name?: string; phone?: string } | null;
};

type ExternalAdminBookingRequestRow = {
  id: string;
  reference: string;
  provider: string;
  provider_listing_id: string;
  property_title: string | null;
  location_label: string | null;
  guest_id: string;
  guest_name: string | null;
  guest_phone: string | null;
  check_in: string;
  check_out: string;
  guest_count: number;
  special_requests: string | null;
  status: string;
  availability_status: string;
  created_at: string;
};

export default function AdminBookingsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [items, setItems] = useState<AdminBooking[]>([]);
  const [assignmentPartners, setAssignmentPartners] = useState<{partner_id:string;full_name:string;company:string;primary_role:string}[]>([]);
  const [assignmentValues, setAssignmentValues] = useState<Record<string,string>>({});
  const [currentAssignments, setCurrentAssignments] = useState<Record<string,string>>({});
  const [assignmentBusy, setAssignmentBusy] = useState('');
  const [selected, setSelected] = useState<AdminBooking | null>(null);
  const [mode, setMode] = useState<'transition' | 'refund'>('transition');
  const [nextStatus, setNextStatus] = useState('checking');
  const [note, setNote] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundRef, setRefundRef] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [refundOnly, setRefundOnly] = useState(false);
  const isRefundReview = (b: AdminBooking) => b.refund_status === 'pending_review' || b.status === 'no_show';
  const canRecordRefund = (b: AdminBooking) => b.booking_source !== 'external' && (b.refund_status === 'pending_review' || b.status === 'no_show');
  const visibleItems = items.filter(b => (!refundOnly || isRefundReview(b)) && (!query.trim() || JSON.stringify(b).toLowerCase().includes(query.trim().toLowerCase())));

  const load = useCallback(async () => {
    if (!db) {
      setError('Admin bookings are not configured.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/bookings');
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

    const [{ data, error: queryError }, { data: providerData }, { data: partnerData }, { data: assignmentData }] = await Promise.all([
      db
      .from('bookings')
      .select(
        'id,reference,property_id,check_in,check_out,guest_count,accommodation_subtotal,guest_total,refundable_deposit,status,refund_status,payment_reference,created_at,properties(title,area),profiles!bookings_guest_id_fkey(full_name,phone)',
      )
      .order('created_at', { ascending: false }),
      db.rpc('admin_list_external_booking_requests'),
      db.rpc('admin_list_provider_assignment_partners'),
      db.rpc('admin_list_provider_listing_assignments'),
    ]);

    setAssignmentPartners((partnerData || []) as {partner_id:string;full_name:string;company:string;primary_role:string}[]);
    const assignmentMap: Record<string,string> = {};
    for (const assignment of (assignmentData || []) as {provider_listing_id:string;partner_id:string}[]) assignmentMap[assignment.provider_listing_id] = assignment.partner_id;
    setCurrentAssignments(assignmentMap);
    if (queryError) {
      setError('Could not load bookings.');
    } else {
      const providerRows = (providerData ?? []) as ExternalAdminBookingRequestRow[];
      const providerItems: AdminBooking[] = providerRows.map(row => ({
        id: row.id,
        reference: row.reference,
        property_id: 'external',
        booking_source: 'external',
        provider: row.provider,
        provider_listing_id: row.provider_listing_id,
        availability_status: row.availability_status,
        check_in: row.check_in,
        check_out: row.check_out,
        guest_count: row.guest_count,
        accommodation_subtotal: 0,
        guest_total: 0,
        refundable_deposit: 0,
        status: row.status,
        refund_status: 'none',
        payment_reference: null,
        special_requests: row.special_requests || null,
        created_at: row.created_at,
        properties: { title: row.property_title || 'HAMLET stay', area: row.location_label || '' },
        profiles: { full_name: row.guest_name || 'Guest', phone: row.guest_phone || '' },
      }));
      setItems([...(data || []) as unknown as AdminBooking[], ...providerItems].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))));
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveProviderAssignment(listingId: string) {
    if (!db) return;
    setAssignmentBusy(listingId);
    setError(''); setNotice('');
    const partnerId = assignmentValues[listingId] || '';
    const { error: rpcError } = await db.rpc('admin_assign_provider_listing', {
      target_provider: 'rayprop', target_listing_id: listingId, target_partner_id: partnerId || null,
    });
    if (rpcError) setError(rpcError.message);
    else { setNotice(partnerId ? 'Provider listing assigned to partner.' : 'Provider listing assignment removed.'); setCurrentAssignments(prev => { const next={...prev}; if(partnerId) next[listingId]=partnerId; else delete next[listingId]; return next; }); }
    setAssignmentBusy('');
  }

  async function handleAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !selected) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'refund') {
        if (!canRecordRefund(selected)) {
          throw new Error('This booking is not eligible for refund review. Only cancelled, disputed or no-show bookings may be considered.');
        }
        if (refundAmount <= 0 || note.trim().length < 8 || refundRef.trim().length < 4) {
          throw new Error(
            'Enter a positive NGN refund amount, an 8-character explanation, and the completed bank / Paystack refund reference.',
          );
        }
        const { error: rpcError } = await db.rpc('record_booking_refund', {
          target_booking_id: selected.id,
          refund_amount_naira: Math.round(refundAmount),
          provider_ref: refundRef.trim() || null,
          refund_note: note.trim(),
        });
        if (rpcError) throw new Error(rpcError.message);
        setNotice(
          `Recorded the completed refund transfer for ${selected.reference} against reference ${refundRef.trim()}.`,
        );
      } else {
        const { error: rpcError } = selected.booking_source === 'external'
          ? await db.rpc('manage_external_booking_request', {
              target_request_id: selected.id,
              decision: nextStatus,
              decision_note: note.trim() || null,
            })
          : await db.rpc('transition_booking', {
              target_booking_id: selected.id,
              next_status: nextStatus,
              transition_note: note.trim() || `Transitioned to ${nextStatus} by admin.`,
            });
        if (rpcError) throw new Error(rpcError.message);
        if (selected.booking_source !== 'external') void triggerBookingNotificationDispatchBestEffort(db, selected.id);
        setNotice(selected.booking_source === 'external' ? `Provider request ${selected.reference}: ${nextStatus.replace(/_/g, ' ')} recorded.` : `Booking ${selected.reference} moved to ${nextStatus}.`);
      }
      setSelected(null);
      setNote('');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Action failed.');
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
            <p className="eyebrow">Booking & Hold Oversight</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              All bookings
            </h1>
          </div>
          {allowed && <AdminNav current="bookings" />}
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
          <p className="mt-8 text-sm text-ink-600">Loading bookings…</p>
        ) : !allowed ? (
          <p className="mt-8 text-sm text-red-800">Administrator access required.</p>
        ) : items.length > 0 ? (
          <div className="mt-6 space-y-3.5">
            <label className="hm-field" style={{ maxWidth: 420 }}>
              <span className="hm-field-label">Search bookings</span>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, email, reference…" className="hm-input" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setRefundOnly(false)} className={`secondary-button min-h-[38px] ${!refundOnly ? 'border-ink-900' : ''}`}>All bookings ({items.length})</button>
              <button type="button" onClick={() => setRefundOnly(true)} className={`secondary-button min-h-[38px] ${refundOnly ? 'border-ink-900' : ''}`}>Refunds awaiting action ({items.filter(isRefundReview).length})</button>
            </div>
            {visibleItems.length === 0 && <p className="hm-meta">No bookings match that search.</p>}
            {visibleItems.map(b => (
              <article
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-ink-100 bg-white p-5"
              >
                <div>
                  <span className="font-mono text-xs font-extrabold text-brass-700">
                    {b.reference}
                  </span>{' '}
                  · <strong className="text-sm text-ink-900">{b.properties?.title || 'Stay'}</strong>
                  <p className="m-0 mt-1 text-xs text-ink-500">
                    Guest: {b.profiles?.full_name || 'Guest'} · {b.check_in} → {b.check_out} · {b.booking_source === 'external' ? 'Guest price: quote pending' : `Stay total: ₦${Number(b.guest_total || 0).toLocaleString('en-NG')}`}
                  </p>
                  {b.booking_source === 'external' && <p className="m-0 mt-1 text-xs font-semibold text-brass-700">RayProp listing {b.provider_listing_id} · Availability: {(b.availability_status || 'needs_confirmation').replace(/_/g, ' ')}</p>}
                  {b.booking_source === 'external' && <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select aria-label={`Assign ${b.reference} to partner`} className="hm-input min-h-[38px] max-w-xs text-xs"
                      value={assignmentValues[b.provider_listing_id || ''] ?? currentAssignments[b.provider_listing_id || ''] ?? ''}
                      onChange={e => setAssignmentValues(prev => ({...prev,[b.provider_listing_id || '']:e.target.value}))}>
                      <option value="">Unassigned</option>
                      {assignmentPartners.map(p => <option key={p.partner_id} value={p.partner_id}>{p.company || p.full_name} · {p.full_name}</option>)}
                    </select>
                    <button type="button" className="secondary-button min-h-[38px]" disabled={assignmentBusy===b.provider_listing_id}
                      onClick={() => void saveProviderAssignment(b.provider_listing_id || '')}>{assignmentBusy===b.provider_listing_id?'Saving…':'Save assignment'}</button>
                  </div>}
                  {b.special_requests && <p className="m-0 mt-1 max-w-2xl text-xs text-ink-600">Guest note: {b.special_requests}</p>}
                </div>

                <div className="flex items-center gap-2.5">
                  <StatusPill tone={statusEntry(b.status).tone}>{statusEntry(b.status).label}</StatusPill>
                  {isRefundReview(b) && <StatusPill tone="warn">{b.status === 'no_show' ? 'No-show review' : 'Refund review'}</StatusPill>}
                  {b.refund_status === 'processed' && <StatusPill tone="ok">Refund processed</StatusPill>}
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(b);
                      setMode('transition');
                      setNextStatus(b.booking_source === 'external' ? 'check_availability' : 'checking');
                      setRefundAmount(Number(b.guest_total || 0));
                      setRefundRef('');
                      setNote('');
                    }}
                    className="secondary-button min-h-[40px]"
                  >
                    Manage
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-3xl border border-dashed border-ink-300 bg-white p-10 text-center text-sm text-ink-500">
            No bookings recorded yet.
          </div>
        )}

        <FocusedDrawer
          error={error}
          open={Boolean(selected)}
          title={selected?.reference || 'Manage booking'}
          subtitle={
            selected
              ? `${selected.profiles?.full_name || 'Guest'} · Current: ${statusEntry(selected.status).label}`
              : undefined
          }
          onClose={() => setSelected(null)}
        >
          {selected && (
            <form onSubmit={handleAction} className="space-y-4">
              <div className="flex gap-1.5 rounded-full bg-paper p-1">
                <button
                  type="button"
                  onClick={() => setMode('transition')}
                  className={`min-h-[40px] flex-1 cursor-pointer rounded-full text-xs font-bold ${
                    mode === 'transition' ? 'bg-white text-ink-900 shadow-xs' : 'text-ink-600'
                  }`}
                >
                  Status transition
                </button>
                <button
                  type="button"
                  disabled={!canRecordRefund(selected)}
                  title={!canRecordRefund(selected) ? 'This booking is not eligible for refund review' : undefined}
                  onClick={() => setMode('refund')}
                  className={`min-h-[40px] flex-1 cursor-pointer rounded-full text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                    mode === 'refund' ? 'bg-white text-ink-900 shadow-xs' : 'text-ink-600'
                  }`}
                >
                  Record ledger refund
                </button>
              </div>

              {mode === 'transition' ? (
                <FormField
                  label={selected.booking_source === 'external' ? 'Provider availability / request decision' : 'Next booking status'}
                  hint={selected.booking_source === 'external' ? 'Not available updates provider availability and declines this request. Decline request only closes this request without changing listing availability. Mark available does not confirm a reservation.' : 'Confirmed status is normally set by verified Paystack webhook.'}
                >
                  {fieldProps => (
                    <select
                      {...fieldProps}
                      value={nextStatus}
                      onChange={e => setNextStatus(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {selected.booking_source === 'external' ? (
                        <>
                          <option value="check_availability">Check availability</option>
                          <option value="mark_available">Mark available</option>
                          <option value="mark_unavailable">Not available (also decline request)</option>
                          <option value="decline_request">Decline request only</option>
                        </>
                      ) : (
                        <>
                          <option value="checking">checking</option>
                          <option value="awaiting_payment">awaiting_payment (2-hour hold)</option>
                          <option value="completed">completed</option>
                          <option value="disputed">disputed</option>
                          <option value="cancelled">cancelled</option>
                          <option value="declined">declined</option>
                          <option value="no_show">no_show</option>
                        </>
                      )}
                    </select>
                  )}
                </FormField>
              ) : (
                <>
                  <p className="m-0 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <strong>Refund review:</strong> This booking is awaiting a refund decision. Process the external Paystack/bank transfer first; only then record its reference here. The database reverses eligible unpaid commissions.
                  </p>
                  <FormField label="Refund amount (NGN)">
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        required
                        type="number"
                        min={1}
                        value={refundAmount}
                        onChange={e => setRefundAmount(Number(e.target.value))}
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>
                  <FormField label="Completed Paystack / bank refund reference">
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        value={refundRef}
                        onChange={e => setRefundRef(e.target.value)}
                        placeholder="Required after transfer has completed"
                        className={FIELD_INPUT_CLASS}
                      />
                    )}
                  </FormField>
                </>
              )}

              <FormField label="Audit note">
                {fieldProps => (
                  <textarea
                    {...fieldProps}
                    required
                    minLength={4}
                    rows={3}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder={selected.booking_source === 'external' ? 'Explain the availability result or reason for declining…' : 'Reason for action…'}
                    className={`${FIELD_INPUT_CLASS} resize-y`}
                  />
                )}
              </FormField>

              <button
                type="submit"
                disabled={busy}
                className="primary-button min-h-[48px] w-full"
              >
                {busy ? 'Recording…' : 'Confirm audited action'}
              </button>
            </form>
          )}
        </FocusedDrawer>
      </main>

      <SiteFooter />
    </div>
  );
}
