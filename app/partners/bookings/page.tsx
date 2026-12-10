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
import { Button, Card, Chip, ChipRow } from '@/components/ui';
import '@/components/partners/bookings.css';
import { PartnerNav } from '../partner-nav';

type Booking = {
  id: string;
  booking_source?: 'hamlet' | 'external';
  availability_status?: string;
  reference: string;
  property_id: string;
  check_in: string;
  check_out: string;
  guest_count: number;
  accommodation_subtotal: number;
  guest_total: number;
  refundable_deposit: number;
  special_requests: string | null;
  status: string;
  payment_deadline: string | null;
  payment_extension_status?: 'requested' | 'approved' | 'declined' | null;
  properties?: { title?: string; area?: string } | null;
  profiles?: { full_name?: string; phone?: string } | null;
};

function formatStayDates(checkIn: string, checkOut: string) {
  const fmt = (iso: string) => {
    const date = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  };
  return `${fmt(checkIn)} – ${fmt(checkOut)}`;
}

const naira = (n: number | string | null | undefined) => `₦${Number(n || 0).toLocaleString('en-NG')}`;

function nightsBetween(checkIn: string, checkOut: string) {
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, Math.round((b - a) / 86_400_000));
}

function lagosTime(iso: string) {
  return new Date(iso).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
}

const EMPTY_COPY: Record<string, string> = {
  needs: 'You are all caught up. New requests will appear here.',
  upcoming: 'No upcoming stays right now.',
  past: 'No past stays yet.',
  all: 'Nothing here right now.',
};

export default function PartnerBookingsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Focused response drawer
  const [decisionTarget, setDecisionTarget] = useState<{
    booking: Booking;
    nextStatus: string;
    label: string;
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [filter, setFilter] = useState<'needs' | 'upcoming' | 'past' | 'all' | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  // Ticks every 30 seconds so a request stops showing once its deadline passes.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  // A guest waiting on a decision about more time to pay needs the partner too.
  const hasPendingExtension = (b: Booking) =>
    b.status === 'awaiting_payment' &&
    b.payment_extension_status === 'requested' &&
    Boolean(b.payment_deadline) &&
    new Date(b.payment_deadline as string).getTime() > nowMs;
  const groupOf = (b: Booking) =>
    ['requested', 'checking'].includes(b.status) || hasPendingExtension(b)
      ? 'needs'
      : ['awaiting_payment', 'confirmed'].includes(b.status) && b.check_out >= today
        ? 'upcoming'
        : 'past';
  const needsCount = bookings.filter(b => groupOf(b) === 'needs').length;
  // Open on what needs the partner, oldest request first.
  // Email links arrive as /partners/bookings?booking=<reference or id>: open on that request.
  const [focusRef] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('booking') || '',
  );
  const focusedBooking = focusRef ? bookings.find(b => b.reference === focusRef || b.id === focusRef) : undefined;
  const activeFilter = filter ?? (focusedBooking ? groupOf(focusedBooking) : needsCount > 0 ? 'needs' : 'all');
  useEffect(() => {
    if (focusedBooking) document.getElementById(`booking-${focusedBooking.id}`)?.scrollIntoView({ block: 'center' });
  }, [focusedBooking?.id, activeFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleBookings = useMemo(() => {
    const list = activeFilter === 'all' ? bookings : bookings.filter(b => groupOf(b) === activeFilter);
    return activeFilter === 'needs' ? [...list].reverse() : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, activeFilter, nowMs]);

  const load = useCallback(async () => {
    if (!db) {
      setError('Partner bookings are not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/bookings');
      return;
    }
    const [{ data: profile }, { data: membership }] = await Promise.all([
      db.from('profiles').select('role,account_status').eq('id', user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
    ]);
    const profileRole = String(profile?.role || 'guest');
    const userRole = profileRole === 'admin' ? 'admin' :
      (profileRole === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
    setRole(userRole);
    if (userRole !== 'partner' && userRole !== 'admin') {
      setLoading(false);
      return;
    }

    const [{ data, error: queryError }, { data: providerData, error: providerError }] = await Promise.all([db
      .from('bookings')
      .select(
        'id,reference,property_id,check_in,check_out,guest_count,accommodation_subtotal,guest_total,refundable_deposit,special_requests,status,payment_deadline,payment_extension_status,properties(title,area),profiles!bookings_guest_id_fkey(full_name,phone)',
      )
      .order('created_at', { ascending: false }),
      db.rpc('partner_list_external_booking_requests'),
    ]);

    if (queryError || providerError) {
      setError('We could not load booking requests. Refresh and try again.');
    } else {
      const nativeRows = (data || []) as unknown as Booking[];
      const externalRows = (providerData || []).map((row: {id:string;reference:string;property_title:string|null;location_label:string|null;guest_name:string|null;guest_phone:string|null;check_in:string;check_out:string;guest_count:number;special_requests:string|null;status:string;availability_status:string}) => ({
        id: row.id, reference: row.reference, property_id: 'external', booking_source: 'external' as const,
        availability_status: row.availability_status, check_in: row.check_in, check_out: row.check_out,
        guest_count: row.guest_count, accommodation_subtotal: 0, guest_total: 0, refundable_deposit: 0,
        special_requests: row.special_requests, status: row.status, payment_deadline: null,
        properties: {title: row.property_title || 'Provider listing', area: row.location_label || ''},
        profiles: {full_name: row.guest_name || 'Guest', phone: row.guest_phone || ''},
      } satisfies Booking));
      setBookings([...nativeRows, ...externalRows].sort((a,b) => String(b.reference).localeCompare(String(a.reference))));
      setError('');
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function executeTransition(
    booking: Booking,
    nextStatus: string,
    noteText: string,
  ) {
    if (!db) return;
    setError('');
    setNotice('');
    setBusyId(booking.id);

    try {
      if (booking.booking_source === 'external') {
        const { error: providerActionError } = await db.rpc('manage_external_booking_request', {
          target_request_id: booking.id, decision: nextStatus, decision_note: noteText.trim() || null,
        });
        if (providerActionError) throw new Error(providerActionError.message);
        setNotice(`Provider request ${booking.reference}: ${nextStatus.replace(/_/g, ' ')} recorded.`);
        setDecisionTarget(null); setDecisionNote(''); await load(); return;
      }
      // Pre-check active holds/confirmed stays or calendar blocks before opening a 2-hour payment hold
      if (nextStatus === 'awaiting_payment') {
        const { data: unavailable } = await db.rpc('get_unavailable_property_ids', {
          requested_check_in: booking.check_in,
          requested_check_out: booking.check_out,
        });
        if (Array.isArray(unavailable) && unavailable.includes(booking.property_id)) {
          throw new Error(
            'Those dates now conflict with an active calendar block, payment hold, or confirmed stay on this property.',
          );
        }
      }

      const { error: rpcError } = await db.rpc('transition_booking', {
        target_booking_id: booking.id,
        next_status: nextStatus,
        transition_note: noteText.trim() || `Updated to ${nextStatus} by property partner.`,
      });
      if (rpcError) throw new Error(rpcError.message);

      void triggerBookingNotificationDispatchBestEffort(db, booking.id);
      setNotice(`Booking ${booking.reference} updated to ${nextStatus.replace(/_/g, ' ')}.`);
      setDecisionTarget(null);
      setDecisionNote('');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not update booking status.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function decideExtension(booking: Booking, approve: boolean) {
    if (!db) return;
    if (
      !window.confirm(
        approve
          ? `Give the guest on ${booking.reference} 30 more minutes to pay? The dates stay held until the new deadline.`
          : `Decline more time on ${booking.reference}? The current payment deadline stays.`,
      )
    )
      return;
    setError('');
    setNotice('');
    setBusyId(booking.id);
    try {
      const { error: rpcError } = await db.rpc('decide_payment_extension', {
        target_booking_id: booking.id,
        approve,
        decision_note: null,
      });
      if (rpcError) throw new Error(rpcError.message);
      void triggerBookingNotificationDispatchBestEffort(db, booking.id);
      setNotice(
        approve
          ? `${booking.reference}: the guest now has 30 more minutes to pay.`
          : `${booking.reference}: request for more time declined. The current deadline stays.`,
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not record your decision.');
    } finally {
      setBusyId('');
    }
  }

  function handleDecisionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decisionTarget) return;
    if (
      (decisionTarget.nextStatus === 'declined' || decisionTarget.booking.booking_source === 'external' && ['mark_unavailable','decline_request'].includes(decisionTarget.nextStatus)) &&
      decisionNote.trim().length < 4
    ) {
      setError('Provide a short reason so the guest understands why dates were declined.');
      return;
    }
    void executeTransition(
      decisionTarget.booking,
      decisionTarget.nextStatus,
      decisionNote,
    );
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Partner Booking Review</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Booking requests
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600">
              Answer requests quickly: guests are waiting, and a fast yes is more likely to turn into a paid stay.
            </p>
          </div>
          {(role === 'partner' || role === 'admin') && (
            <PartnerNav current="bookings" />
          )}
        </div>

        {error && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="hm-notice hm-notice-ok mt-5">
            {notice}
          </p>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading booking requests…</p>
        ) : bookings.length > 0 ? (
          <div className="bk-list">
            <ChipRow label="Filter bookings">
              {(
                [
                  ['needs', `Needs your response (${needsCount})`],
                  ['upcoming', 'Upcoming'],
                  ['past', 'Past'],
                  ['all', 'All'],
                ] as const
              ).map(([id, label]) => (
                <Chip key={id} pressed={activeFilter === id} onClick={() => setFilter(id)}>
                  {label}
                </Chip>
              ))}
            </ChipRow>
            {visibleBookings.length === 0 && <p className="bk-empty">{EMPTY_COPY[activeFilter]}</p>}
            {visibleBookings.map(b => {
              const nights = nightsBetween(b.check_in, b.check_out);
              const group = groupOf(b);
              return (
                <Card as="article" key={b.id} id={`booking-${b.id}`} className={`bk-card bk-${group}${focusedBooking?.id === b.id ? ' bk-focus' : ''}`}>
                  <div className="bk-top">
                    <div>
                      <span className="bk-ref">{b.reference}</span>
                      <h2 className="bk-title">{b.properties?.title || 'Assigned property'}</h2>
                      <p className="bk-meta">
                        {formatStayDates(b.check_in, b.check_out)}
                        {nights > 0 && <> · {nights} {nights === 1 ? 'night' : 'nights'}</>} · {b.guest_count}{' '}
                        {b.guest_count === 1 ? 'guest' : 'guests'} · <strong>{b.profiles?.full_name || 'Verified guest'}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2"><StatusPill tone={statusEntry(b.status).tone}>{statusEntry(b.status).label}</StatusPill>{b.booking_source === 'external' && <StatusPill tone={b.availability_status === 'available' ? 'ok' : b.availability_status === 'unavailable' ? 'bad' : 'warn'}>{(b.availability_status || 'needs confirmation').replace(/_/g,' ')}</StatusPill>}</div>
                  </div>

                  {b.booking_source !== 'external' && <dl className="bk-money">
                    <div>
                      <dt>Your rate for this stay</dt>
                      <dd className="hm-money">{naira(b.accommodation_subtotal)}</dd>
                    </div>
                    <div>
                      <dt>Guest pays (fees included)</dt>
                      <dd className="hm-money">{naira(b.guest_total)}</dd>
                    </div>
                    {Number(b.refundable_deposit) > 0 && (
                      <div>
                        <dt>Caution deposit</dt>
                        <dd className="hm-money">{naira(b.refundable_deposit)}</dd>
                      </div>
                    )}
                  </dl>}

                  {b.status === 'awaiting_payment' && b.booking_source !== 'external'  && b.payment_deadline && !hasPendingExtension(b) && (
                    <p className="bk-callout">
                      Dates are held for the guest until <strong>{lagosTime(b.payment_deadline)}</strong> Lagos time. They are released automatically if payment is not made.
                    </p>
                  )}

                  {b.booking_source !== 'external' && hasPendingExtension(b) && (
                    <div className="bk-callout bk-callout-ask">
                      <p>
                        <strong>The guest is asking for 30 more minutes to pay.</strong> Current deadline:{' '}
                        {lagosTime(b.payment_deadline as string)} Lagos time. If you don&apos;t respond, the booking expires then.
                      </p>
                      <div className="bk-actions">
                        <Button size="sm" disabled={busyId === b.id} onClick={() => void decideExtension(b, true)}>
                          Give 30 more minutes
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busyId === b.id} onClick={() => void decideExtension(b, false)}>
                          Decline
                        </Button>
                      </div>
                    </div>
                  )}

                  {b.special_requests && (
                    <p className="bk-note">
                      <strong>Guest note:</strong> {b.special_requests}
                    </p>
                  )}

                  {b.booking_source === 'external' && ['requested','checking'].includes(b.status) && <div className="bk-actions bk-actions-bar">
                    {b.status === 'requested' && <Button variant="ghost" disabled={busyId===b.id} onClick={() => void executeTransition(b,'check_availability','Partner is checking provider availability.')}>I&apos;m checking availability</Button>}
                    <Button disabled={busyId===b.id} onClick={() => {setDecisionNote('');setDecisionTarget({booking:b,nextStatus:'mark_available',label:'Mark listing available'});}}>Mark available</Button>
                    <Button variant="ghost" disabled={busyId===b.id} onClick={() => {setDecisionNote('');setDecisionTarget({booking:b,nextStatus:'mark_unavailable',label:'Not available (decline request)'});}}>Not available</Button>
                    <Button variant="ghost" disabled={busyId===b.id} onClick={() => {setDecisionNote('');setDecisionTarget({booking:b,nextStatus:'decline_request',label:'Decline request only'});}}>Decline request</Button>
                  </div>}
                  {b.booking_source !== 'external' && (['requested', 'checking'].includes(b.status) || (b.status === 'confirmed' && b.check_in <= today)) && (
                    <div className="bk-actions bk-actions-bar">
                      {b.status === 'requested' && (
                        <Button
                          variant="ghost"
                          disabled={busyId === b.id}
                          onClick={() => void executeTransition(b, 'checking', 'Partner is checking calendar availability.')}
                        >
                          I&apos;m checking the dates
                        </Button>
                      )}

                      {['requested', 'checking'].includes(b.status) && (
                        <>
                          <Button
                            disabled={busyId === b.id}
                            onClick={() => {
                              setDecisionNote('');
                              setDecisionTarget({ booking: b, nextStatus: 'awaiting_payment', label: 'Accept dates & open 2-hour payment hold' });
                            }}
                          >
                            Accept & request payment
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={busyId === b.id}
                            onClick={() => {
                              setDecisionNote('');
                              setDecisionTarget({ booking: b, nextStatus: 'declined', label: 'Decline booking request' });
                            }}
                          >
                            Decline
                          </Button>
                        </>
                      )}

                      {b.status === 'confirmed' && b.check_in <= today && (
                        <>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setDecisionNote('');
                              setDecisionTarget({ booking: b, nextStatus: 'completed', label: 'Mark stay completed' });
                            }}
                            disabled={busyId === b.id || b.check_out > today}
                            title={b.check_out > today ? 'Available after check-out' : undefined}
                          >
                            Mark stay completed
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={busyId === b.id}
                            onClick={() => {
                              setDecisionNote('');
                              setDecisionTarget({ booking: b, nextStatus: 'no_show', label: 'Record guest no-show' });
                            }}
                          >
                            Record no-show
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="bk-empty-card">
            <h2>No booking requests yet</h2>
            <p>When a guest asks to book one of your stays it lands here. Sharing your listings is the fastest way to get the first one.</p>
            <Button href="/partners/marketing">Open Share &amp; Studio</Button>
          </Card>
        )}

        <FocusedDrawer
          error={error}
          open={Boolean(decisionTarget)}
          title={decisionTarget?.label || 'Respond to booking'}
          subtitle={decisionTarget?.booking.reference}
          onClose={() => setDecisionTarget(null)}
        >
          {decisionTarget && (
            <form onSubmit={handleDecisionSubmit} className="space-y-4">
              <div className="rounded-2xl bg-paper p-4 text-xs text-ink-700">
                <p className="m-0 font-bold text-ink-900">
                  {decisionTarget.booking.properties?.title || 'Stay'} ·{' '}
                  {formatStayDates(decisionTarget.booking.check_in, decisionTarget.booking.check_out)}
                </p>
                {decisionTarget.nextStatus === 'awaiting_payment' && (
                  <dl className="hm-accept-summary">
                    <div><dt>Your rate for this stay</dt><dd className="hm-money">₦{Number(decisionTarget.booking.accommodation_subtotal || 0).toLocaleString('en-NG')}</dd></div>
                    <div><dt>Guest pays (fees included)</dt><dd className="hm-money">₦{Number(decisionTarget.booking.guest_total || 0).toLocaleString('en-NG')}</dd></div>
                    {Number(decisionTarget.booking.refundable_deposit) > 0 && (
                      <div><dt>Refundable caution deposit</dt><dd className="hm-money">₦{Number(decisionTarget.booking.refundable_deposit).toLocaleString('en-NG')}</dd></div>
                    )}
                    <p>Accepting holds these dates. The guest then has 2 hours to pay inside HAMLET; the stay is confirmed once payment is verified. If they don't pay in time, the dates are released automatically. The guest can ask you once for 30 more minutes; you approve or decline it here.</p>
                  </dl>
                )}
                <p className="m-0 mt-1">
                  Guest: {decisionTarget.booking.profiles?.full_name || 'Verified guest'} (
                  {decisionTarget.booking.guest_count} guests)
                </p>
              </div>

              <FormField
                label={
                  (decisionTarget.nextStatus === 'declined' || ['mark_unavailable','decline_request'].includes(decisionTarget.nextStatus))
                    ? 'Reason for declining'
                    : 'Note for guest / audit log'
                }
                optional={!['declined','mark_unavailable','decline_request'].includes(decisionTarget.nextStatus)}
              >
                {fieldProps => (
                  <textarea
                    {...fieldProps}
                    rows={3}
                    maxLength={500}
                    required={['declined','mark_unavailable','decline_request'].includes(decisionTarget.nextStatus)}
                    value={decisionNote}
                    onChange={e => setDecisionNote(e.target.value)}
                    placeholder={
                      ['declined','mark_unavailable','decline_request'].includes(decisionTarget.nextStatus)
                        ? 'e.g. Provider confirmed these dates are unavailable.'
                        : 'Optional handover or welcome note…'
                    }
                    className={`${FIELD_INPUT_CLASS} resize-y`}
                  />
                )}
              </FormField>

              <button
                type="submit"
                disabled={Boolean(busyId)}
                className={`${['declined','mark_unavailable','decline_request'].includes(decisionTarget.nextStatus) ? 'secondary-button' : 'primary-button'} min-h-[48px] w-full`}
              >
                {busyId ? 'Updating…' : decisionTarget.label}
              </button>
            </form>
          )}
        </FocusedDrawer>
      </main>

      <SiteFooter />
    </div>
  );
}
