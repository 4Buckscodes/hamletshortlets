'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import { bookingAmountDueNgn, formatNaira, lagosIsoDateOffset, nightsBetween } from '@/lib/pricing';
import { useCurrency } from '@/lib/currency';
import { buildNextSignInPath } from '@/lib/authRedirect';
import { hasStoredSession, loadBrowserSupabase } from '@/lib/browser-supabase-lazy';
import {
  extractShareTokenFromSearchParams,
  readPropertyShareTokenHint,
  readVisitorSessionKey,
} from '@/lib/share-engine';
import { FocusedDrawer, FormField } from '@/components/forms/ProgressiveFormPrimitives';
import DateRangeField from '@/components/pinui/DateRangeField';
import RequestTimeline from '@/components/booking/RequestTimeline';

type Props = {
  propertyId: string;
  propertyTitle: string;
  guestNightlyRate: number;
  cleaningFee: number;
  deposit: number;
  capacity: number | null;
  firstAvailableDate?: string | null;
  priceNeedsConfirmation?: boolean;
  locationLabel?: string;
};

function formatDay(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Stays already taken for these dates, or null when the calendar could not be read. */
async function readUnavailableIds(checkIn: string, checkOut: string): Promise<string[] | null> {
  try {
    const db = await loadBrowserSupabase();
    if (!db) return null;
    const { data, error } = await db.rpc('get_unavailable_property_ids', {
      requested_check_in: checkIn,
      requested_check_out: checkOut,
    });
    return error || !Array.isArray(data) ? null : (data as string[]);
  } catch {
    return null;
  }
}

export default function BookingRequestForm({
  propertyId,
  propertyTitle,
  guestNightlyRate,
  cleaningFee,
  deposit,
  capacity,
  firstAvailableDate,
  priceNeedsConfirmation = false,
  locationLabel,
}: Props) {
  const { currency, formatPrice, formatCautionDeposit } = useCurrency();
  const maxGuests = Math.max(1, Math.min(capacity || 10, 20));
  const minCheckIn = useMemo(() => {
    const today = lagosIsoDateOffset(0);
    return firstAvailableDate && firstAvailableDate > today ? firstAvailableDate : today;
  }, [firstAvailableDate]);

  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState(1);
  const [requests, setRequests] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [calendarConflict, setCalendarConflict] = useState<string | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);
  const [checkingCalendar, setCheckingCalendar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createdReference, setCreatedReference] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [dateError, setDateError] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        // No saved sign-in on this device means signed out: nothing to load.
        const db = hasStoredSession() ? await loadBrowserSupabase() : null;
        const session = db ? (await db.auth.getSession()).data.session : null;
        if (active) setSignedIn(Boolean(session));
      } catch {
        // Unknown: the note under the button stays general.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate booking intent from URL query params (?checkIn=...&checkOut=...&guests=...)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const qIn = params.get('checkIn');
      const qOut = params.get('checkOut');
      const qGuests = Number(params.get('guests'));
      if (qIn && /^\d{4}-\d{2}-\d{2}$/.test(qIn)) setCheckIn(qIn);
      if (params.get('resume') === '1') {
        try {
          const note = window.sessionStorage.getItem(`hamlet:booking-note:${propertyId}`);
          if (note) {
            setRequests(note);
            setNoteOpen(true);
          }
        } catch {
          // ignore
        }
      }
      if (qOut && /^\d{4}-\d{2}-\d{2}$/.test(qOut)) setCheckOut(qOut);
      if (Number.isInteger(qGuests) && qGuests >= 1 && qGuests <= maxGuests) {
        setGuests(qGuests);
      }
      // Back from sign-in with a booking intent: bring the request straight back into view.
      if (params.get('resume') === '1' && qIn && qOut && qOut > qIn) {
        setResumed(true);
        if (window.matchMedia('(max-width: 1023px)').matches) {
          setMobileSheetOpen(true);
        } else {
          document.querySelector('.hm-detail-aside')?.scrollIntoView({ block: 'start' });
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [maxGuests, propertyId]);

  const nights =
    checkIn && checkOut && checkOut > checkIn ? nightsBetween(checkIn, checkOut) : 0;

  // Check calendar conflicts automatically when valid dates are chosen
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setCalendarConflict(null);
      setDatesOpen(false);
      if (priceNeedsConfirmation || !nights || nights < 1) {
        setCheckingCalendar(false);
        return;
      }
      setCheckingCalendar(true);
      const unavailable = await readUnavailableIds(checkIn, checkOut);
      if (!active) return;
      setCheckingCalendar(false);
      // Say nothing either way when the calendar could not be read.
      if (!unavailable) return;
      if (unavailable.includes(propertyId)) {
        setCalendarConflict(
          'Those dates aren’t available for this stay. Please pick different dates.',
        );
      } else {
        setDatesOpen(true);
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [propertyId, priceNeedsConfirmation, checkIn, checkOut, nights]);

  // This prop is already the guest-facing nightly price (markup included).
  // Do not feed it back through calculateGuestPricing or the markup would be applied twice.
  const domesticNightly = Number.isFinite(guestNightlyRate) && guestNightlyRate > 0
    ? Math.round(guestNightlyRate)
    : null;
  const guestAccommodationTotal = domesticNightly === null ? 0 : domesticNightly * Math.max(1, nights);
  const guestStayTotal = guestAccommodationTotal + Math.max(0, Math.round(cleaningFee));
  // One payment covers the stay and the refundable deposit, so this is the total the guest sees.
  const amountDue = bookingAmountDueNgn({ guest_total: guestStayTotal, refundable_deposit: deposit });

  const nightsLabel = `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  const requestSent = Boolean(createdReference || message);

  // The form is replaced by the confirmation, so focus moves there instead of being lost.
  useEffect(() => {
    if (!requestSent) return;
    Array.from(document.querySelectorAll<HTMLElement>('.hm-booking-success'))
      .find(node => node.offsetParent !== null)
      ?.focus({ preventScroll: true });
  }, [requestSent]);

  function buildIntentReturnUrl() {
    const qs = new URLSearchParams();
    const currentParams = new URLSearchParams(window.location.search);
    for (const key of ['state', 'city', 'area', 'bedrooms']) {
      const value = currentParams.get(key);
      if (value) qs.set(key, value);
    }
    if (checkIn) qs.set('checkIn', checkIn);
    if (checkOut) qs.set('checkOut', checkOut);
    qs.set('guests', String(guests));
    qs.set('resume', '1');
    // Keep the guest's arrival note across sign-in (this tab only).
    try {
      if (requests.trim()) window.sessionStorage.setItem(`hamlet:booking-note:${propertyId}`, requests);
    } catch {
      // Storage can be unavailable; the note is optional.
    }
    const activeShareToken =
      (typeof window !== 'undefined'
        ? extractShareTokenFromSearchParams(new URLSearchParams(window.location.search))
        : null) || readPropertyShareTokenHint(propertyId);
    if (activeShareToken) qs.set('ref', activeShareToken);
    return `/stays/${encodeURIComponent(propertyId)}?${qs.toString()}`;
  }

  async function handleStepSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setDateError(false);
    setMessage('');

    if (!checkIn || !checkOut) {
      setError('Choose your check-in and check-out dates to send a request.');
      setDateError(true);
      return;
    }
    if (!nights || nights < 1) {
      setError('Check-out must be at least one night after check-in.');
      setDateError(true);
      return;
    }
    if (nights > 60) {
      setError('Online booking requests are limited to 1–60 nights.');
      return;
    }
    if (checkIn < minCheckIn) {
      setError(`The earliest check-in for this stay is ${formatDay(minCheckIn)}.`);
      return;
    }
    if (guests > maxGuests) {
      setError(`This stay accommodates up to ${maxGuests} guests.`);
      return;
    }
    if (calendarConflict) {
      setError(calendarConflict);
      return;
    }

    setBusy(true);
    try {
      const db = await loadBrowserSupabase().catch(() => {
        throw new Error('We couldn’t send your request. Check your connection and try again; nothing has been charged.');
      });
      if (!db) {
        setError('Booking requests are not configured on this deployment yet.');
        return;
      }
      const { data: sessionData } = await db.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        window.location.assign(
          buildNextSignInPath({ next: buildIntentReturnUrl() }),
        );
        return;
      }

      const response = await fetch('/api/booking-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          propertyId,
          propertyTitle,
          locationLabel,
          checkIn,
          checkOut,
          guests,
          specialRequests: requests.trim(),
          quoteCurrency: currency,
          visitorSessionKey: readVisitorSessionKey(),
          shareToken:
            extractShareTokenFromSearchParams(new URLSearchParams(window.location.search)) ||
            readPropertyShareTokenHint(propertyId),
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        booking?: { reference?: string };
        message?: string;
      };
      if (!response.ok) {
        if (response.status === 401) {
          window.location.assign(
            buildNextSignInPath({ next: buildIntentReturnUrl() }),
          );
          return;
        }
        throw new Error(result.error || 'We couldn’t send your request. Nothing has been charged; please try again.');
      }
      setCreatedReference(result.booking?.reference || null);
      setMessage(
        result.message ||
          'Booking request sent. The property partner will confirm availability before payment opens.',
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'We couldn’t send your request. Check your connection and try again; nothing has been charged.',
      );
    } finally {
      setBusy(false);
    }
  }

  const renderFormBody = (variant: 'card' | 'sheet') => {
    if (domesticNightly === null && !priceNeedsConfirmation) {
      return (
        <div
          role="status"
          className="hm-notice"
          style={{ flexDirection: 'column', gap: 4 }}
        >
          <p className="m-0 font-bold">Price currently unavailable</p>
          <p className="m-0">
            Contact <strong>hello@hamlet.rest</strong> for rate confirmation.
          </p>
        </div>
      );
    }

    if (requestSent) {
      return (
        <div
          role="status"
          tabIndex={-1}
          className="hm-booking-success"
        >
          <div>
            {variant === 'card' && <h3 className="hm-h3" style={{ marginBottom: 6 }}>Request sent</h3>}
            <p className="hm-request-trip">
              {nights > 0 ? `${formatDay(checkIn)} to ${formatDay(checkOut)} · ` : ''}
              {guests} {guests === 1 ? 'guest' : 'guests'}
            </p>
            {createdReference && <p className="hm-booking-ref">Reference: {createdReference}</p>}
          </div>

          <RequestTimeline priceNeedsConfirmation={priceNeedsConfirmation} />

          <div className="grid gap-2 pt-1">
            <Link href="/account/bookings" className="hm-btn hm-btn-primary hm-btn-block">
              Follow it in My bookings
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedReference(null);
                setMessage('');
              }}
              className="hm-btn hm-btn-ghost hm-btn-block"
            >
              Try other dates
            </button>
          </div>
        </div>
      );
    }

    return (
      <form onSubmit={handleStepSubmit} className="hm-booking-form" noValidate>
        <div className="hm-booking-date-range" data-initial-focus aria-invalid={dateError || undefined}>
          <DateRangeField
            start={checkIn}
            end={checkOut}
            minDate={minCheckIn}
            onChange={(start, end) => {
              setCheckIn(start);
              setCheckOut(end);
              setError('');
              setDateError(false);
            }}
          />
          <input type="hidden" name="checkIn" value={checkIn} />
          <input type="hidden" name="checkOut" value={checkOut} />
          {checkingCalendar ? (
            <p className="hm-booking-date-summary" role="status">Checking your dates…</p>
          ) : datesOpen ? (
            <p className="hm-booking-date-summary hm-booking-date-open" role="status">
              <Check size={14} strokeWidth={2.5} aria-hidden="true" /> Open for your dates
            </p>
          ) : null}
        </div>

        {error && dateError && (
          <p role="alert" className="hm-notice hm-notice-bad">
            {error}
          </p>
        )}
        {calendarConflict && (
          <p role="alert" className="hm-notice hm-notice-bad">
            {calendarConflict}
          </p>
        )}

        <FormField label="Guests">
          {fieldProps => (
            <select {...fieldProps} value={guests} onChange={e => setGuests(Number(e.target.value) || 1)} className="hm-input">
              {Array.from({ length: maxGuests }, (_, i) => i + 1).map(count => (
                <option key={count} value={count}>
                  {count} {count === 1 ? 'guest' : 'guests'}
                </option>
              ))}
            </select>
          )}
        </FormField>

        {noteOpen ? (
          <FormField label="Arrival time or requests" optional>
            {fieldProps => (
              <textarea
                {...fieldProps}
                autoFocus={!resumed}
                rows={2}
                maxLength={1000}
                value={requests}
                onChange={e => setRequests(e.target.value)}
                placeholder="e.g. Arriving around 9pm from the airport"
                className="hm-input"
                style={{ resize: 'vertical' }}
              />
            )}
          </FormField>
        ) : (
          <button type="button" className="hm-booking-note-open" onClick={() => setNoteOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Add arrival time or a request
          </button>
        )}

        {/* What makes up the total beside the button (`src/lib/pricing.ts`); left out when there is nothing to add. */}
        {!priceNeedsConfirmation && domesticNightly !== null && ((nights > 0 && (cleaningFee > 0 || currency !== 'NGN')) || deposit > 0) && (
          <div className="hm-booking-breakdown">
            {nights > 0 && (cleaningFee > 0 || deposit > 0) && (
              <div className="hm-booking-line">
                <span>{nightsLabel} · fees included</span>
                <span className="hm-money">{formatPrice(guestAccommodationTotal)}</span>
              </div>
            )}
            {nights > 0 && cleaningFee > 0 && (
              <div className="hm-booking-line">
                <span>Cleaning</span>
                <span className="hm-money">{formatPrice(cleaningFee)}</span>
              </div>
            )}
            {deposit > 0 && (
              <div className="hm-booking-line hm-booking-line-muted">
                <span>
                  Refundable caution deposit
                  <small>Paid with your booking, returned after check-out inspection</small>
                </span>
                <span className="hm-money">{formatCautionDeposit(deposit)}</span>
              </div>
            )}
            {currency !== 'NGN' && nights > 0 && (
              <div className="hm-booking-line">
                <span>
                  Total in naira
                  <small>Shown in {currency} at today’s rate, held for 30 minutes</small>
                </span>
                <span className="hm-money">{formatNaira(amountDue)}</span>
              </div>
            )}
          </div>
        )}

        {error && !dateError && error !== calendarConflict && (
          <p id={`booking-error-${variant}`} role="alert" className="hm-notice hm-notice-bad">
            {error}
          </p>
        )}

        <div className="hm-booking-foot">
          <div className="hm-booking-foot-row">
            <p className="hm-booking-foot-total" aria-live="polite">
              {domesticNightly === null ? (
                <><b>Price on request</b><small>Confirmed before you pay</small></>
              ) : nights > 0 ? (
                <>
                  <b>{priceNeedsConfirmation ? 'About ' : ''}{formatPrice(amountDue)}</b>
                  <small>{priceNeedsConfirmation ? `${nightsLabel}, to be confirmed` : `Total for ${nightsLabel}${deposit > 0 ? ', deposit included' : ''}`}</small>
                </>
              ) : variant === 'sheet' ? (
                <><b>{formatPrice(domesticNightly, { roundWhole: true })}</b><small>per night, fees included</small></>
              ) : (
                <><b>Your total</b><small>Add dates to see it</small></>
              )}
            </p>
            <button type="submit" className="hm-btn hm-btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Request to book'}
              {!busy && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </div>
          <p className="hm-field-hint">
            {resumed && signedIn
              ? 'You’re signed in and your dates are saved. Nothing is charged now.'
              : priceNeedsConfirmation
                ? 'Nothing is charged now. HAMLET confirms your dates and the final price first; taxes and charges may apply.'
                : signedIn === false
                  ? 'Nothing is charged now. Next you sign in or create a free account; your dates are kept.'
                  : 'Nothing is charged now. You pay only if the partner accepts.'}
          </p>
        </div>
      </form>
    );
  };

  return (
    <>
      {/* Laptops and up. Phones and tablets use the bottom bar and its sheet instead. */}
      <div className="hm-card hm-booking hm-booking-scope hm-booking-card">
        {!requestSent && <div className="hm-booking-head">
          <p className="hm-booking-rate">
            {domesticNightly !== null ? (
              <>
                {formatPrice(domesticNightly, { roundWhole: true })}{' '}
                <span className="hm-meta" style={{ display: 'inline' }}>
                  / night · fees included
                </span>
              </>
            ) : (
              <span className="hm-meta" style={{ fontWeight: 700 }}>
                {priceNeedsConfirmation ? 'Price on request' : 'Price unavailable'}
              </span>
            )}
          </p>
        </div>}

        {renderFormBody('card')}
      </div>

      {/* Mobile Sticky Bottom Action Bar (never obscures content due to pb-24 on detail main) */}
      <div className="hm-booking-bar">
        <div className="hm-booking-bar-inner">
          <div className="min-w-0">
            <p className="hm-booking-bar-price">
              {domesticNightly === null ? (
                <span className="hm-meta" style={{ fontWeight: 700 }}>
                  {priceNeedsConfirmation ? 'Price on request' : 'Price unavailable'}
                </span>
              ) : (
                <>
                  {nights > 0
                    ? `${priceNeedsConfirmation ? 'About ' : ''}${formatPrice(amountDue)}`
                    : formatPrice(domesticNightly, { roundWhole: true })}
                  <span className="hm-meta" style={{ display: 'inline', marginLeft: 4 }}>
                    {nights > 0 ? '' : '/ night'}
                  </span>
                </>
              )}
            </p>
            <p className="hm-meta" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {requestSent ? 'Request sent' : nights > 0 ? `${nightsLabel}, no charge yet` : 'Fees included'}
            </p>
          </div>
          <button
            type="button"
            disabled={domesticNightly === null && !priceNeedsConfirmation}
            onClick={() => setMobileSheetOpen(true)}
            className="hm-btn hm-btn-primary"
          >
            {requestSent ? 'What’s next' : nights > 0 ? 'Request to book' : 'Check dates'}
          </button>
        </div>
      </div>

      <FocusedDrawer
        open={mobileSheetOpen}
        title={requestSent ? 'Request sent' : 'Request to book'}
        subtitle={propertyTitle}
        onClose={() => setMobileSheetOpen(false)}
      >
        <div className="hm-booking-scope">{renderFormBody('sheet')}</div>
      </FocusedDrawer>
    </>
  );
}
