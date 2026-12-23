'use client';

import '@/components/ui/hamlet-detail.css';
import { loadBookingPropertySummaries, withPropertySummaries } from '@/lib/bookingProperties';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCcw,
  AlertCircle,
} from 'lucide-react';
import { extractEdgeFunctionError } from '@/lib/supabase';
import {
  getBrowserSupabase,
  isMissingSchemaObjectError,
  triggerBookingNotificationDispatchBestEffort,
} from '@/lib/next-supabase';
import { isQuoteExpired } from '@/lib/pricing';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import {
  FocusedDrawer,
  FormField,
} from '@/components/forms/ProgressiveFormPrimitives';
import { Chip, ChipRow } from '@/components/ui';
import BookingCard, { type GuestBooking } from '@/components/booking/BookingCard';
import { bookingGroup, sortBookings, type BookingGroup } from '@/lib/bookingNextStep';
import { AccountNav } from '../account-nav';

type ExternalBookingRequestRow = {
  id: string;
  reference: string;
  property_title: string | null;
  location_label: string | null;
  guest_id: string;
  check_in: string;
  check_out: string;
  guest_count: number;
  status: string;
  created_at: string;
};

type GuestIdType = 'passport' | 'drivers_licence' | 'nin_card' | 'voters_card';
const GUEST_ID_TYPES: Array<{ id: GuestIdType; label: string }> = [
  { id: 'passport', label: 'International passport' },
  { id: 'drivers_licence', label: "Driver's licence" },
  { id: 'nin_card', label: 'NIN card' },
  { id: 'voters_card', label: "Voter's card" },
];
const GUEST_ID_MAX_BYTES = 5 * 1024 * 1024;
const GUEST_ID_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function guestIdFileProblem(file: File | null): string {
  if (!file) return '';
  if (!GUEST_ID_MIME.includes(file.type)) return 'Use a JPG, PNG, WebP or PDF file.';
  if (file.size > GUEST_ID_MAX_BYTES) return 'That file is over 5 MB. Choose a smaller photo.';
  return '';
}

type BookingFilter = 'all' | BookingGroup;
const BOOKING_FILTERS: Array<{ id: BookingFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pay', label: 'To pay' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'past', label: 'Past' },
  { id: 'closed', label: 'Closed' },
];

export default function GuestBookingsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [items, setItems] = useState<GuestBooking[]>([]);
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  // Ticks every 30 seconds so the payment countdown stays current.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const sortedItems = useMemo(() => sortBookings(items, nowMs), [items, nowMs]);
  const visibleItems = filter === 'all' ? sortedItems : sortedItems.filter(b => bookingGroup(b, nowMs) === filter);
  const filterCounts: Partial<Record<BookingFilter, number>> = { all: items.length };
  for (const b of items) {
    const group = bookingGroup(b, nowMs);
    filterCounts[group] = (filterCounts[group] ?? 0) + 1;
  }
  const [paymentReturnRef, setPaymentReturnRef] = useState<string | null>(null);

  // Wayfinder probe drawer state
  const [wayfinderBooking, setWayfinderBooking] = useState<GuestBooking | null>(null);
  const [wayfinderState, setWayfinderState] = useState<{
    loading: boolean;
    deployed: boolean;
    ready: boolean;
    summary?: string;
    details?: Array<{ label: string; text: string }>;
    steps?: Array<{ heading?: string; instruction?: string }>;
    codes?: Array<{ label: string; value: string }>;
    codesUnlockAt?: string | null;
  } | null>(null);

  // Post-stay feedback drawer state
  const [feedbackBooking, setFeedbackBooking] = useState<GuestBooking | null>(null);
  const [rating, setRating] = useState(0);
  const [drawerError, setDrawerError] = useState('');
  const [idBooking, setIdBooking] = useState<GuestBooking | null>(null);
  const [idDrawerError, setIdDrawerError] = useState('');
  const [idRejectionNote, setIdRejectionNote] = useState('');
  const [idType, setIdType] = useState<GuestIdType>('passport');
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);
  const [idConsent, setIdConsent] = useState(false);
  const [idFullName, setIdFullName] = useState('');
  const [idDob, setIdDob] = useState('');
  const [idUploading, setIdUploading] = useState(false);
  const [feedbackComment, setFeedbackComment] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Account access is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    if (!session.session) {
      window.location.assign('/signin?next=/account/bookings');
      return;
    }

    // Opportunistically sweep expired payment holds (a scheduled job also runs every 5 minutes)
    await db.rpc('expire_overdue_bookings').then(
      () => undefined,
      () => undefined,
    );

    const [{ data, error: queryError }, { data: providerData, error: providerError }] = await Promise.all([
      db
      .from('bookings')
      .select(
        'id,reference,property_id,check_in,check_out,guest_count,guest_total,refundable_deposit,status,payment_deadline,payment_extension_status,payment_reference,quote_currency,quoted_guest_total,exchange_rate_ngn_per_unit,quote_expires_at,created_at',
      )
      .order('created_at', { ascending: false }),
      db.from('external_booking_requests')
        .select('id,reference,property_title,location_label,guest_id,check_in,check_out,guest_count,status,created_at')
        .order('created_at', { ascending: false }),
    ]);

    if (queryError) {
      setError('We could not load your booking requests. Please refresh and try again.');
    } else {
      const summaries = await loadBookingPropertySummaries(db);
      const hamletItems = withPropertySummaries((data || []) as unknown as GuestBooking[], summaries) as unknown as GuestBooking[];
      const providerRows = providerError ? [] : (providerData ?? []) as ExternalBookingRequestRow[];
      const providerItems: GuestBooking[] = providerRows.map(row => ({
        id: row.id,
        reference: row.reference,
        property_id: '',
        requiresConfirmation: true,
        check_in: row.check_in,
        check_out: row.check_out,
        guest_count: row.guest_count,
        guest_total: 0,
        refundable_deposit: 0,
        status: row.status,
        created_at: row.created_at,
        properties: { title: row.property_title || 'HAMLET stay', area: row.location_label || '', image_urls: [] },
      }));
      setItems([...hamletItems, ...providerItems].sort((a, b) => b.created_at.localeCompare(a.created_at)));
      setError('');
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('payment') === 'return') {
        setPaymentReturnRef(params.get('booking') || 'your booking');
      }
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function cancelBooking(booking: GuestBooking) {
    if (
      !db ||
      !window.confirm(
        `Cancel ${booking.reference}? The dates are released for other guests. Nothing has been charged, so there is nothing to refund.`,
      )
    )
      return;
    setError('');
    setNotice('');
    setBusyId(booking.id);
    try {
      const { error: rpcError } = booking.requiresConfirmation
        ? await db.rpc('transition_external_booking_request', {
            target_request_id: booking.id,
            next_status: 'cancelled',
            transition_note: 'Cancelled by guest from account bookings.',
          })
        : await db.rpc('transition_booking', {
            target_booking_id: booking.id,
            next_status: 'cancelled',
            transition_note: 'Cancelled by guest from account bookings.',
          });
      if (rpcError) throw new Error(rpcError.message);
      if (!booking.requiresConfirmation) void triggerBookingNotificationDispatchBestEffort(db, booking.id);
      setNotice(`Booking request ${booking.reference} has been cancelled.`);
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not cancel this booking request.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function requestMoreTime(booking: GuestBooking) {
    if (
      !db ||
      !window.confirm(
        `Ask the host for 30 more minutes to pay for ${booking.reference}? You can ask only once. Until they answer, your current deadline still applies.`,
      )
    )
      return;
    setError('');
    setNotice('');
    setBusyId(booking.id);
    try {
      const { error: rpcError } = await db.rpc('request_payment_extension', {
        target_booking_id: booking.id,
      });
      if (rpcError) throw new Error(rpcError.message);
      void triggerBookingNotificationDispatchBestEffort(db, booking.id);
      setNotice(`We've asked the host for 30 more minutes on ${booking.reference}. We'll email you when they answer.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not ask for more time.');
    } finally {
      setBusyId('');
    }
  }

  async function startPaystackCheckout(booking: GuestBooking) {
    if (!db) return;
    setError('');
    setNotice('');
    setBusyId(booking.id);
    try {
      // One ID on file is enough for every booking: ask only when none is stored (or HAMLET rejected it).
      const { data: idData } = await db.rpc('my_guest_identity_status');
      const idStatus = (idData as { status?: string; review_note?: string | null } | null) ?? { status: 'none' };
      if (idStatus.status === 'none' || idStatus.status === 'rejected') {
        setIdRejectionNote(idStatus.status === 'rejected' ? idStatus.review_note || '' : '');
        setIdDrawerError('');
        setIdBooking(booking);
        setBusyId('');
        return;
      }
      // Refresh foreign-currency quote automatically if 30-min FX quote expired
      if (
        booking.quote_currency &&
        booking.quote_currency !== 'NGN' &&
        isQuoteExpired(booking.quote_expires_at)
      ) {
        const { error: fxErr } = await db.rpc('refresh_booking_fx_quote', {
          target_booking_id: booking.id,
          target_currency: booking.quote_currency,
        });
        if (fxErr) {
          throw new Error(fxErr.message);
        }
      }

      const callbackUrl = `${window.location.origin}/account/bookings?payment=return&booking=${encodeURIComponent(
        booking.reference,
      )}`;
      const { data, error: fnError } = await db.functions.invoke('paystack-initialize', {
        body: {
          booking_id: booking.id,
          callback_url: callbackUrl,
        },
      });

      if (fnError) {
        const message = await extractEdgeFunctionError(
          fnError,
          'Online payment checkout is not available right now. Your payment hold remains active until the deadline and no charge was made.',
        );
        throw new Error(message);
      }

      const payload = data as {
        ok?: boolean;
        authorization_url?: string;
        error?: string;
      } | null;

      if (!payload?.ok || !payload.authorization_url) {
        throw new Error(
          payload?.error ||
            'Online card checkout could not be initialized. No payment was taken.',
        );
      }

      window.location.assign(payload.authorization_url);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not start Paystack checkout. No charge was made.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function submitGuestId(event: FormEvent) {
    event.preventDefault();
    if (!db || !idBooking) return;
    const needsBack = idType !== 'passport';
    const problem =
      guestIdFileProblem(idFront) ||
      (needsBack ? guestIdFileProblem(idBack) : '') ||
      (idFullName.trim().length < 3 || !/\s/.test(idFullName.trim()) ? 'Enter your full name as it appears on your ID.' : '') ||
      (!idDob || idDob >= new Date().toISOString().slice(0, 10) || idDob < '1900-01-01' ? 'Enter your date of birth as it appears on your ID.' : '') ||
      (!idFront ? 'Choose a photo of the front of your ID.' : '') ||
      (needsBack && !idBack ? 'Choose a photo of the back of your ID.' : '') ||
      (!idConsent ? 'Please agree so HAMLET can keep your ID for verification.' : '');
    if (problem) {
      setIdDrawerError(problem);
      return;
    }
    setIdDrawerError('');
    setIdUploading(true);
    try {
      const { data: userData } = await db.auth.getUser();
      const userId = userData.user?.id;
      if (!userId || !idFront) throw new Error('Sign in again to upload your ID.');
      const stamp = Date.now();
      const extOf = (f: File) => (f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg');
      const frontPath = `${userId}/${stamp}-front.${extOf(idFront)}`;
      const up1 = await db.storage.from('guest-ids').upload(frontPath, idFront, { contentType: idFront.type, upsert: false });
      if (up1.error) throw new Error(up1.error.message);
      let backPath: string | null = null;
      if (needsBack && idBack) {
        backPath = `${userId}/${stamp}-back.${extOf(idBack)}`;
        const up2 = await db.storage.from('guest-ids').upload(backPath, idBack, { contentType: idBack.type, upsert: false });
        if (up2.error) throw new Error(up2.error.message);
      }
      const { error: rpcError } = await db.rpc('submit_guest_identity', {
        next_id_type: idType,
        next_front_path: frontPath,
        next_back_path: backPath,
        consent: idConsent,
        next_full_name: idFullName.trim(),
        next_date_of_birth: idDob,
      });
      if (rpcError) throw new Error(rpcError.message);
      const booking = idBooking;
      setIdBooking(null);
      setIdFront(null);
      setIdBack(null);
      setIdConsent(false);
      setIdFullName('');
      setIdDob('');
      setNotice('Your ID is saved. You will not be asked again. Taking you to payment…');
      await startPaystackCheckout(booking);
    } catch (caught) {
      setIdDrawerError(caught instanceof Error ? caught.message : 'Could not upload your ID. Try again.');
    } finally {
      setIdUploading(false);
    }
  }

  async function openWayfinder(booking: GuestBooking) {
    setDrawerError('');
    if (!db) return;
    setWayfinderBooking(booking);
    setWayfinderState({ loading: true, deployed: false, ready: false });
    const { data, error: rpcError } = await db.rpc('get_guest_booking_wayfinder', {
      target_booking_id: booking.id,
    });
    if (rpcError) {
      if (isMissingSchemaObjectError(rpcError)) {
        setWayfinderState({ loading: false, deployed: false, ready: false });
        return;
      }
      setWayfinderState({
        loading: false,
        deployed: true,
        ready: false,
        summary: rpcError.message,
      });
      return;
    }
    // Shape returned by get_guest_booking_wayfinder (see migration 20261024180000).
    const payload = (data || {}) as {
      guide_available?: boolean;
      guide?: {
        guest_introduction?: string | null;
        entrance_instructions?: string | null;
        security_desk_instructions?: string | null;
        building_instructions?: string | null;
        route_to_door?: string | null;
        parking_or_dropoff_instructions?: string | null;
        checkin_instructions?: string | null;
        steps?: Array<{ heading?: string; instruction?: string }>;
      } | null;
      has_sensitive_codes?: boolean;
      codes_unlocked?: boolean;
      codes_unlock_at?: string | null;
      secrets?: {
        gate_access_code?: string | null;
        building_access_code?: string | null;
        lockbox_or_smartlock_code?: string | null;
        wifi_network_name?: string | null;
        wifi_password?: string | null;
      } | null;
    };
    const guide = payload.guide ?? null;
    const detailFields: Array<[string, string | null | undefined]> = [
      ['Getting in', guide?.entrance_instructions],
      ['Security desk', guide?.security_desk_instructions],
      ['The building', guide?.building_instructions],
      ['To your door', guide?.route_to_door],
      ['Parking and drop-off', guide?.parking_or_dropoff_instructions],
      ['Check-in', guide?.checkin_instructions],
    ];
    // Access codes are shown only when the server says they are unlocked for this booking window.
    const codesVisible = Boolean(payload.has_sensitive_codes && payload.codes_unlocked && payload.secrets);
    const secrets = codesVisible ? payload.secrets : null;
    const codeFields: Array<[string, string | null | undefined]> = [
      ['Gate code', secrets?.gate_access_code],
      ['Building code', secrets?.building_access_code],
      ['Lockbox or smart-lock code', secrets?.lockbox_or_smartlock_code],
      ['Wi-Fi network', secrets?.wifi_network_name],
      ['Wi-Fi password', secrets?.wifi_password],
    ];
    setWayfinderState({
      loading: false,
      deployed: true,
      ready: Boolean(payload.guide_available),
      summary: guide?.guest_introduction ?? undefined,
      details: detailFields
        .filter((f): f is [string, string] => Boolean(f[1]?.trim()))
        .map(([label, text]) => ({ label, text })),
      steps: guide?.steps ?? [],
      codes: codeFields
        .filter((f): f is [string, string] => Boolean(f[1]?.trim()))
        .map(([label, value]) => ({ label, value })),
      codesUnlockAt:
        payload.has_sensitive_codes && !payload.codes_unlocked ? payload.codes_unlock_at ?? null : null,
    });
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !feedbackBooking) return;
    if (!rating) {
      setDrawerError('Choose a rating from 1 to 5.');
      return;
    }
    setBusyId(feedbackBooking.id);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc('submit_booking_feedback', {
        target_booking_id: feedbackBooking.id,
        feedback_rating: rating,
        feedback_category: 'overall_stay',
        feedback_comment: feedbackComment.trim() || null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setNotice(`Thank you — your feedback for ${feedbackBooking.reference} has been recorded.`);
      setFeedbackBooking(null);
      setFeedbackComment('');
      setRating(0);
    } catch (caught) {
      setDrawerError(
        caught instanceof Error ? caught.message : 'Could not save stay feedback.',
      );
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-band-compact" aria-labelledby="account-title">
          <div className="hm-shell hm-band-inner">
            <div className="hm-band-row">
              <div className="hm-band-copy">
                <p className="hm-label">Guest account</p>
                <h1 id="account-title" className="hm-display">
                  Your bookings
                </h1>
              </div>
              <Link href="/stays" className="hm-btn hm-btn-lime">
                Find a new stay
              </Link>
            </div>
            <AccountNav current="bookings" />
          </div>
        </section>
        <div className="hm-shell hm-section-tight hm-account">

        {/* Honest Server-Verified Payment Return Banner */}
        {paymentReturnRef && (
          <div
            role="status"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white p-4 text-xs leading-relaxed text-ink-800 shadow-xs"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brass-700" />
              <span>
                <strong>Returned from checkout ({paymentReturnRef}):</strong> Status updates once Paystack confirms payment. Refresh if still processing.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="hm-btn hm-btn-ghost min-h-[40px] shrink-0"
            >
              <RefreshCcw className="h-3.5 w-3.5 shrink-0" />
              Refresh status
            </button>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-5 hm-notice hm-notice-bad"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-5 hm-notice hm-notice-ok"
          >
            {notice}
          </p>
        )}

        {loading ? (
          <p role="status" className="mt-8 text-sm text-ink-600">
            Loading your bookings…
          </p>
        ) : items.length > 0 ? (
          <div className="hm-booking-list">
            <ChipRow label="Filter bookings" className="hm-chip-row-scroll">
              {BOOKING_FILTERS.filter(f => filterCounts[f.id] || f.id === filter).map(f => (
                <Chip key={f.id} pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                  {filterCounts[f.id] ? <span className="hm-chip-count">{filterCounts[f.id]}</span> : null}
                </Chip>
              ))}
            </ChipRow>
            {visibleItems.length === 0 && (
              <div className="hm-empty"><p className="hm-empty-title">Nothing under {BOOKING_FILTERS.find(f => f.id === filter)?.label.toLowerCase()}.</p><p className="hm-body">Bookings move here as their status changes. Switch filter to see the rest.</p></div>
            )}
            {visibleItems.map(b => (
              <BookingCard
                key={b.id}
                booking={b}
                nowMs={nowMs}
                busy={busyId === b.id}
                onPay={() => void startPaystackCheckout(b)}
                onMoreTime={() => void requestMoreTime(b)}
                onGuide={() => void openWayfinder(b)}
                onFeedback={() => {
                  setDrawerError('');
                  setFeedbackBooking(b);
                }}
                onCancel={() => void cancelBooking(b)}
                onRefresh={() => void load()}
              />
            ))}
          </div>
        ) : (
          <div className="hm-empty mt-8">
            <h2 className="hm-empty-title">No bookings yet</h2>
            <p className="hm-body">When you request a stay it appears here, with its status, payment deadline and arrival guide.</p>
            <div>
              <Link href="/stays" className="hm-btn hm-btn-primary">
                Explore Lagos shortlets
              </Link>
            </div>
          </div>
        )}

        {/* Safe Wayfinder Arrival Drawer (honestly gated if migration is not yet deployed) */}
        <FocusedDrawer
          error={drawerError}
          open={Boolean(wayfinderBooking)}
          title="Arrival guide"
          subtitle={wayfinderBooking?.reference}
          onClose={() => setWayfinderBooking(null)}
        >
          {wayfinderState?.loading ? (
            <p className="text-sm text-ink-600">Checking arrival guidance…</p>
          ) : !wayfinderState?.deployed ? (
            <div className="space-y-3 rounded-2xl border border-ink-200 bg-paper p-4 text-sm leading-relaxed text-ink-700">
              <p className="m-0 font-bold text-ink-900">
                Your arrival guide isn&apos;t available yet
              </p>
              <p className="m-0 text-xs text-ink-600">
                Your stay is confirmed ({wayfinderBooking?.reference}). If check-in is close and you still need directions, report an issue from this booking and HAMLET will help.
              </p>
            </div>
          ) : !wayfinderState.ready ? (
            <div className="space-y-3 rounded-2xl border border-ink-200 bg-paper p-4 text-sm leading-relaxed text-ink-700">
              <p className="m-0 font-bold text-ink-900">
                The arrival guide for this stay isn&apos;t ready yet
              </p>
              <p className="m-0 text-xs text-ink-600">
                {wayfinderState.summary ||
                  'It will appear here once it is ready. If check-in is close and it is still missing, report an issue from this booking.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {wayfinderState.summary && (
                <p className="text-sm leading-relaxed text-ink-700">
                  {wayfinderState.summary}
                </p>
              )}
              {wayfinderState.details && wayfinderState.details.length > 0 && (
                <dl className="space-y-2 text-sm text-ink-700">
                  {wayfinderState.details.map(item => (
                    <div key={item.label}>
                      <dt className="font-bold text-ink-900">{item.label}</dt>
                      <dd className="m-0">{item.text}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {wayfinderState.steps && wayfinderState.steps.length > 0 && (
                <ol className="space-y-2.5 pl-5 text-sm text-ink-700">
                  {wayfinderState.steps.map((st, idx) => (
                    <li key={idx}>
                      <strong>{st.heading || `Step ${idx + 1}`}:</strong>{' '}
                      {st.instruction || ''}
                    </li>
                  ))}
                </ol>
              )}
              {wayfinderState.codes && wayfinderState.codes.length > 0 && (
                <dl className="space-y-1.5 rounded-2xl border border-ink-200 bg-paper p-4 text-sm text-ink-700">
                  {wayfinderState.codes.map(item => (
                    <div key={item.label} className="flex justify-between gap-4">
                      <dt className="font-bold text-ink-900">{item.label}</dt>
                      <dd className="m-0 font-mono">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {wayfinderState.codesUnlockAt && (
                <p className="m-0 text-xs text-ink-600">
                  Access codes unlock shortly before check-in
                  {' '}({new Date(wayfinderState.codesUnlockAt).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })}).
                </p>
              )}
            </div>
          )}
        </FocusedDrawer>

        {/* One-time ID upload before the first payment */}
        <FocusedDrawer
          error={idDrawerError}
          open={Boolean(idBooking)}
          title="Verify your ID once"
          subtitle={idBooking?.reference}
          onClose={() => (idUploading ? undefined : setIdBooking(null))}
        >
          <form onSubmit={submitGuestId} className="space-y-4">
            <p className="m-0 text-sm leading-relaxed text-ink-700">
              Hosts need to know who is staying. Upload one valid ID now and you will never be asked again, on this or any future booking. Only HAMLET can see it.
            </p>
            {idRejectionNote && (
              <p className="m-0 rounded-2xl bg-paper p-3 text-sm text-ink-900">
                Your last upload was not accepted: {idRejectionNote}
              </p>
            )}
            <FormField label="Type of ID">
              {fieldProps => (
                <select
                  {...fieldProps}
                  value={idType}
                  onChange={e => {
                    setIdType(e.target.value as GuestIdType);
                    setIdBack(null);
                  }}
                  className="hm-input"
                >
                  {GUEST_ID_TYPES.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              )}
            </FormField>
 <FormField label="Full name on ID">
              {fieldProps => (
                <input
                  {...fieldProps}
                  type="text"
                  autoComplete="name"
                  value={idFullName}
                  onChange={e => setIdFullName(e.target.value)}
                  placeholder="As written on your ID"
                  className="hm-input"
                />
              )}
            </FormField>
            <FormField label="Date of birth">
              {fieldProps => (
                <input
                  {...fieldProps}
                  type="date"
                  autoComplete="bday"
                  value={idDob}
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={e => setIdDob(e.target.value)}
                  className="hm-input"
                />
              )}
            </FormField>
            <FormField label="Front of ID" hint="JPG, PNG, WebP or PDF, up to 5 MB">
              {fieldProps => (
                <input
                  {...fieldProps}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={e => setIdFront(e.target.files?.[0] ?? null)}
                  className="hm-input"
                />
              )}
            </FormField>
            {idType !== 'passport' && (
              <FormField label="Back of ID" hint="JPG, PNG, WebP or PDF, up to 5 MB">
                {fieldProps => (
                  <input
                    {...fieldProps}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={e => setIdBack(e.target.files?.[0] ?? null)}
                    className="hm-input"
                  />
                )}
              </FormField>
            )}
            <label className="flex items-start gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={idConsent}
                onChange={e => setIdConsent(e.target.checked)}
                className="mt-1"
              />
              <span>
                I agree that HAMLET may store this ID to verify my identity and keep stays safe. It is kept private and is never shown to hosts.
              </span>
            </label>
            <button type="submit" disabled={idUploading} className="hm-btn hm-btn-primary min-h-[48px] w-full">
              {idUploading ? 'Uploading…' : 'Save ID and continue to payment'}
            </button>
          </form>
        </FocusedDrawer>

        {/* Post-Stay Feedback Drawer */}
        <FocusedDrawer
          error={drawerError}
          open={Boolean(feedbackBooking)}
          title="Share post-stay feedback"
          subtitle={feedbackBooking?.reference}
          onClose={() => setFeedbackBooking(null)}
        >
          <form onSubmit={submitFeedback} className="space-y-4">
            <FormField label="Overall rating (1–5)">
              {fieldProps => (
                <select
                  {...fieldProps}
                  value={rating}
                  onChange={e => setRating(Number(e.target.value))}
                  className="hm-input"
                >
                  <option value={0} disabled>
                    Choose a rating
                  </option>
                  {[5, 4, 3, 2, 1].map(r => (
                    <option key={r} value={r}>
                      {r} / 5
                    </option>
                  ))}
                </select>
              )}
            </FormField>

            <FormField label="Comments" optional>
              {fieldProps => (
                <textarea
                  {...fieldProps}
                  rows={4}
                  maxLength={1500}
                  value={feedbackComment}
                  onChange={e => setFeedbackComment(e.target.value)}
                  placeholder="How did the stay match the listing description?"
                  className={`hm-input resize-y`}
                />
              )}
            </FormField>

            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="hm-btn hm-btn-primary min-h-[48px] w-full"
            >
              {busyId ? 'Saving…' : 'Submit feedback'}
            </button>
          </form>
        </FocusedDrawer>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
