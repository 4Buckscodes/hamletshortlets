'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { bookingAmountDueNgn } from '@/lib/pricing';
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
import '@/components/admin/admin-desk.css';

type AdminBooking = {
  id: string;
  reference: string;
  property_id: string;
  booking_source?: 'hamlet' | 'external';
  provider?: string;
  provider_listing_id?: string;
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

type RayPropNotificationStatus = {
  request_id: string;
  email_status: string | null;
  email_attempts: number | null;
  email_sent_at: string | null;
  email_error: string | null;
  whatsapp_status: string | null;
  whatsapp_attempts: number | null;
  whatsapp_error: string | null;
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

function buildBookingWhatsAppMessage(booking: AdminBooking): string {
  const guestName = booking.profiles?.full_name?.trim() || 'Guest';
  const propertyName = booking.properties?.title?.trim() || 'HAMLET stay';
  const location = booking.properties?.area?.trim();
  const source = booking.booking_source === 'external' ? 'RayProp partner request' : 'HAMLET property booking';
  const lines = [
    'Hello, this is HAMLET.',
    '',
    'We have received a new shortlet booking request and need your confirmation.',
    '',
    `Reference: ${booking.reference}`,
    `Property: ${propertyName}${location ? ` (${location})` : ''}`,
    `Guest: ${guestName}`,
    `Check-in: ${booking.check_in}`,
    `Check-out: ${booking.check_out}`,
    `Guests: ${booking.guest_count}`,
    `Request type: ${source}`,
    ...(booking.booking_source === 'external'
      ? ['Availability: Please confirm availability and current price with the provider.']
      : ['Availability: Please confirm that the property is available for these dates.']),
    ...(booking.special_requests?.trim() ? [`Guest requests: ${booking.special_requests.trim()}`] : []),
    '',
    'Please reply with availability and any relevant details. Thank you.',
  ];
  return lines.join('\\n');
}

export default function AdminBookingsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [items, setItems] = useState<AdminBooking[]>([]);
  const [rayPropDelivery, setRayPropDelivery] = useState<Record<string, RayPropNotificationStatus>>({});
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

    const [{ data, error: queryError }, { data: providerData }, { data: deliveryData }] = await Promise.all([
      db
      .from('bookings')
      .select(
        'id,reference,property_id,check_in,check_out,guest_count,accommodation_subtotal,guest_total,refundable_deposit,status,refund_status,payment_reference,created_at,properties(title,area),profiles!bookings_guest_id_fkey(full_name,phone)',
      )
      .order('created_at', { ascending: false }),
      db.rpc('admin_list_external_booking_requests'),
      db.rpc('admin_list_rayprop_notification_status'),
    ]);

    if (queryError) {
      setError('Could not load bookings.');
    } else {
      const deliveryRows = (deliveryData ?? []) as RayPropNotificationStatus[];
      setRayPropDelivery(Object.fromEntries(deliveryRows.map(row => [row.request_id, row])));
      const providerRows = (providerData ?? []) as ExternalAdminBookingRequestRow[];
      const providerItems: AdminBooking[] = providerRows.map(row => ({
        id: row.id,
        reference: row.reference,
        property_id: 'external',
        booking_source: 'external',
        provider: row.provider,
        provider_listing_id: row.provider_listing_id,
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
          ? await db.rpc('transition_external_booking_request', {
              target_request_id: selected.id,
              next_status: nextStatus,
              transition_note: note.trim() || `Updated provider request to ${nextStatus}.`,
            })
          : await db.rpc('transition_booking', {
              target_booking_id: selected.id,
              next_status: nextStatus,
              transition_note: note.trim() || `Transitioned to ${nextStatus} by admin.`,
            });
        if (rpcError) throw new Error(rpcError.message);
        if (selected.booking_source !== 'external') void triggerBookingNotificationDispatchBestEffort(db, selected.id);
        setItems(current => current.map(item =>
          item.id === selected.id ? { ...item, status: nextStatus } : item,
        ));
        setNotice(`Booking ${selected.reference} moved to ${nextStatus}.`);
      }
      setSelected(null);
      setNote('');
      // The database decides refund_status when a paid booking is cancelled, so read it back; otherwise
      // the refund tab stays disabled until the page is reloaded.
      if (mode === 'refund' || nextStatus === 'cancelled') await load();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      const networkFailure =
        caught instanceof TypeError ||
        /load failed|failed to fetch|networkerror|network request failed/i.test(message);

      // A dropped response does not prove that the database rejected the write. Re-read the
      // authoritative request before asking an admin to retry, otherwise a successful decline
      // could be submitted a second time or shown as still awaiting a response.
      if (networkFailure && selected.booking_source === 'external' && mode === 'transition') {
        try {
          const { data, error: refreshError } = await db.rpc('admin_list_external_booking_requests');
          if (!refreshError) {
            const refreshedRow = ((data ?? []) as ExternalAdminBookingRequestRow[])
              .find(row => row.id === selected.id);
            if (refreshedRow) {
              const refreshedBooking = { ...selected, status: refreshedRow.status };
              setItems(current => current.map(item =>
                item.id === selected.id ? refreshedBooking : item,
              ));
              if (refreshedRow.status === nextStatus) {
                setSelected(null);
                setNote('');
                setError('');
                setNotice(
                  `HAMLET confirms ${selected.reference} is now ${nextStatus}. The original response was interrupted, but the change was saved.`,
                );
                return;
              }
              setSelected(refreshedBooking);
              setError(
                `The request is still ${refreshedRow.status}. HAMLET did not confirm the change; check your connection and try again.`,
              );
              return;
            }
          }
        } catch {
          // Keep the drawer open and explain that the write outcome is unknown.
        }
        setError(
          'Connection was interrupted while updating this request. HAMLET could not verify whether the change saved. Refresh the bookings list before retrying.',
        );
      } else {
        setError(message || 'Action failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <header className="ad-head">
          <p className="eyebrow">Booking &amp; hold oversight</p>
          <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
            Every booking, <em>on one desk.</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            Search any request, stay or hold, move it through its statuses, and work refunds and no-show reviews.
          </p>
        </header>

        {error && <p role="alert" className="ad-note ad-note-bad">{error}</p>}
        {notice && <p role="status" className="ad-note ad-note-ok">{notice}</p>}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading bookings…</p>
        ) : !allowed ? (
          <p className="ad-note ad-note-bad">Administrator access required.</p>
        ) : items.length > 0 ? (
          <div className="mt-6 space-y-3.5">
            <label className="hm-field" style={{ maxWidth: 420 }}>
              <span className="hm-field-label">Search bookings</span>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, email, reference…" className="hm-input" />
            </label>
            <div className="ad-tabs" role="tablist" aria-label="Filter bookings">
              <button type="button" role="tab" aria-selected={!refundOnly} className={`ad-tab${!refundOnly ? ' is-active' : ''}`} onClick={() => setRefundOnly(false)}>All bookings <span>{items.length}</span></button>
              <button type="button" role="tab" aria-selected={refundOnly} className={`ad-tab${refundOnly ? ' is-active' : ''}`} onClick={() => setRefundOnly(true)}>Refunds awaiting action <span>{items.filter(isRefundReview).length}</span></button>
            </div>
            {visibleItems.length === 0 && <p className="hm-meta">No bookings match that search.</p>}
            {visibleItems.map(b => (
              <article
                key={b.id}
                className="ad-row"
              >
                <div>
                  <span className="ad-ref">
                    {b.reference}
                  </span>{' '}
                  · <strong className="text-sm text-ink-900">{b.properties?.title || 'Stay'}</strong>
                  <p className="m-0 mt-1 text-xs text-ink-500">
                    Guest: {b.profiles?.full_name || 'Guest'} · {b.check_in} → {b.check_out} · {b.booking_source === 'external' ? 'Guest price: quote pending' : `Stay total: ₦${Number(b.guest_total || 0).toLocaleString('en-NG')}${Number(b.refundable_deposit) > 0 ? ` + ₦${Number(b.refundable_deposit).toLocaleString('en-NG')} deposit` : ''}`}
                  </p>
                  {b.booking_source === 'external' && <p className="m-0 mt-1 text-xs font-semibold text-brass-700">Internal source: RayProp API · Listing {b.provider_listing_id}</p>}
                  {b.booking_source === 'external' && (() => {
                    const delivery = rayPropDelivery[b.id];
                    return (
                      <p className="m-0 mt-1 text-xs text-ink-600">
                        RayProp email: <strong>{delivery?.email_status || 'Status unavailable'}</strong>
                        {delivery?.email_attempts ? ' · ' + delivery.email_attempts + ' attempt(s)' : ''}
                        {' · '}WhatsApp: <strong>{delivery?.whatsapp_status || 'Status unavailable'}</strong>
                        {delivery?.email_error ? <span className="block text-red-700">Email issue: {delivery.email_error}</span> : null}
                        {delivery?.whatsapp_error ? <span className="block text-red-700">WhatsApp issue: {delivery.whatsapp_error}</span> : null}
                      </p>
                    );
                  })()}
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
                      // External requests must open on their persisted status. Defaulting every
                      // request to "checking" can accidentally submit a stale/invalid transition.
                      setNextStatus(b.booking_source === 'external' ? b.status : 'checking');
                      setRefundAmount(bookingAmountDueNgn(b));
                      setRefundRef('');
                      setNote('');
                    }}
                    className="ad-btn"
                  >
                    Manage
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ad-empty">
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
                  label={selected.booking_source === 'external' ? 'Provider request status' : 'Next booking status'}
                  hint={selected.booking_source === 'external' ? 'This changes HAMLET’s internal request queue only; it does not place or confirm a provider reservation.' : 'Confirmed status is normally set by verified Paystack webhook.'}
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
                          <option value="checking">checking</option>
                          <option value="requested">requested</option>
                          <option value="declined">declined</option>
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
                    {Number(selected.refundable_deposit) > 0 && (
                      <> The amount starts as the stay total plus the ₦{Number(selected.refundable_deposit).toLocaleString('en-NG')} caution deposit. Leave the deposit out if it is refunded under Caution deposits.</>
                    )}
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
                    placeholder="Reason for action…"
                    className={`${FIELD_INPUT_CLASS} resize-y`}
                  />
                )}
              </FormField>

              <a
                href={`https://wa.me/${selected.booking_source === 'external' ? '2349113349815' : ''}?text=${encodeURIComponent(buildBookingWhatsAppMessage(selected))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-button flex min-h-[48px] w-full items-center justify-center gap-2"
              >
                {selected.booking_source === 'external' ? 'Prepare RayProp WhatsApp message' : 'Prepare WhatsApp message'}
              </a>
              <p className="m-0 text-xs leading-5 text-ink-500">
                {selected.booking_source === 'external' ? 'WhatsApp opens directly to HAMLET’s internal RayProp contact with the request pre-filled. Review it and tap Send. This number is never shown to guests, and HAMLET does not send automatically.' : 'WhatsApp opens with the request pre-filled. Select the relevant property partner and tap Send. HAMLET does not send it automatically.'}
              </p>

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
