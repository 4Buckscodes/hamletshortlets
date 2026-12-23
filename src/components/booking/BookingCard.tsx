'use client';

import Link from 'next/link';
import { BedDouble, ChevronDown, Compass, CreditCard, MessageSquarePlus, RefreshCcw, Search } from 'lucide-react';
import { StatusPill } from '@/components/ui';
import { statusEntry } from '@/lib/statusLabels';
import { formatCurrencyAmount, useCurrency, type DisplayCurrency } from '@/lib/currency';
import { bookingAmountDueNgn, formatNaira, isQuoteExpired } from '@/lib/pricing';
import { bookingNextStep, findStaysHref, guestStatusLabel, payByLabel, paymentTimeLeft, paymentWindowClosed } from '@/lib/bookingNextStep';
import RequestTimeline from './RequestTimeline';

export type GuestBooking = {
  id: string;
  reference: string;
  property_id: string;
  requiresConfirmation?: boolean;
  check_in: string;
  check_out: string;
  guest_count: number;
  guest_total: number;
  refundable_deposit: number;
  status: string;
  payment_deadline?: string | null;
  payment_extension_status?: 'requested' | 'approved' | 'declined' | null;
  payment_reference?: string | null;
  quote_currency?: string | null;
  quoted_guest_total?: number | null;
  exchange_rate_ngn_per_unit?: number | null;
  quote_expires_at?: string | null;
  created_at: string;
  properties?: { title?: string; area?: string; image_urls?: string[] | null } | null;
};

type Props = {
  booking: GuestBooking;
  nowMs: number;
  busy: boolean;
  onPay: () => void;
  onMoreTime: () => void;
  onGuide: () => void;
  onFeedback: () => void;
  onCancel: () => void;
  onRefresh: () => void;
};

function formatStayDates(checkIn: string, checkOut: string) {
  const fmt = (iso: string) => {
    const date = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  };
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
  return `${fmt(checkIn)} to ${fmt(checkOut)}${nights > 0 ? ` · ${nights} ${nights === 1 ? 'night' : 'nights'}` : ''}`;
}

/** The total once. Naira appears a second time only when the guest is reading another currency, because naira is what is charged. */
function BookingMoney({ booking }: { booking: GuestBooking }) {
  const { currency, formatPrice } = useCurrency();
  // No price exists yet: the next step says HAMLET confirms it first.
  if (booking.requiresConfirmation) return null;
  const total = bookingAmountDueNgn(booking);
  const deposit = Number(booking.refundable_deposit || 0);
  const rate = Number(booking.exchange_rate_ngn_per_unit);
  const quoted = booking.quote_currency && booking.quote_currency !== 'NGN' && Number.isFinite(Number(booking.quoted_guest_total)) && (deposit <= 0 || rate > 0);
  const shown = quoted
    ? formatCurrencyAmount(Number(booking.quoted_guest_total) + (deposit > 0 ? deposit / rate : 0), booking.quote_currency as DisplayCurrency)
    : formatPrice(total);
  const foreign = quoted || currency !== 'NGN';
  return (
    <>
      <p className="hm-booking-money"><b>{shown}</b> total{foreign ? `, charged as ${formatNaira(total)}` : ''}</p>
      {quoted && booking.status === 'awaiting_payment' && (
        <p className="hm-meta">
          {isQuoteExpired(booking.quote_expires_at)
            ? `The ${booking.quote_currency} rate refreshes when you pay`
            : `The ${booking.quote_currency} rate is held for 30 minutes from the quote`}
        </p>
      )}
      {deposit > 0 && <p className="hm-meta">Includes a {formatNaira(deposit)} refundable caution deposit</p>}
    </>
  );
}

export default function BookingCard({ booking: b, nowMs, busy, onPay, onMoreTime, onGuide, onFeedback, onCancel, onRefresh }: Props) {
  const next = bookingNextStep(b, nowMs);
  const status = statusEntry(b.status);
  const left = paymentTimeLeft(b.payment_deadline, nowMs);
  const title = b.properties?.title || 'HAMLET stay';
  const image = b.properties?.image_urls?.[0];
  const canCancel = ['requested', 'checking', 'awaiting_payment'].includes(b.status);
  const hasStayFile = !b.requiresConfirmation && (b.status === 'confirmed' || b.status === 'completed');
  const canReport = !b.requiresConfirmation;
  const canAskTime = next.action === 'pay' && !b.payment_extension_status && !paymentWindowClosed(b.payment_deadline, nowMs);
  // Finished and closed bookings keep only what identifies them.
  const quiet = next.step === null;
  const headingId = `booking-${b.id}`;

  return (
    <article className="hm-trip" data-action={next.action ?? 'none'} data-quiet={quiet || undefined} aria-labelledby={headingId}>
      <div className="hm-trip-head">
        <div className="hm-media hm-trip-photo">{image ? <img src={image} alt="" loading="lazy" decoding="async" /> : <BedDouble size={22} aria-hidden="true" />}</div>
        <div className="hm-trip-copy">
          <StatusPill tone={status.tone}>{guestStatusLabel(b, nowMs) ?? status.label}</StatusPill>
          <h2 id={headingId} className="hm-h3">{title}</h2>
          <p className="hm-meta">
            {b.properties?.area ? `${b.properties.area} · ` : ''}{b.guest_count} {b.guest_count === 1 ? 'guest' : 'guests'}
          </p>
          <p className="hm-trip-dates">{formatStayDates(b.check_in, b.check_out)}</p>
          {quiet ? null : <BookingMoney booking={b} />}
        </div>
      </div>

      <div className="hm-trip-next">
        {next.title && <p className="hm-trip-next-title">{next.title}</p>}
        {next.detail && <p className="hm-meta">{next.detail}</p>}
        {next.step !== null && <RequestTimeline compact current={next.step} priceNeedsConfirmation={b.requiresConfirmation} />}

        {next.action === 'pay' && (
          <>
            {b.payment_extension_status && (
              <p className="hm-meta">
                {b.payment_extension_status === 'requested'
                  ? 'You asked for 30 more minutes. Until the host answers, this deadline applies.'
                  : b.payment_extension_status === 'approved'
                    ? 'The host gave you 30 more minutes, included below.'
                    : 'The host couldn’t give you more time.'}
              </p>
            )}
            <div className="hm-trip-deadline" data-urgent={left?.urgent || undefined}>
              <b>{left ? left.text : 'Pay within 2 hours of acceptance'}</b>
              {left && b.payment_deadline ? <span>{payByLabel(b.payment_deadline)}</span> : null}
            </div>
            <button type="button" disabled={busy} onClick={onPay} className="hm-btn hm-btn-primary hm-btn-block" aria-describedby={headingId}>
              <CreditCard size={18} aria-hidden="true" />
              {busy ? 'Opening Paystack…' : `Pay ${formatNaira(bookingAmountDueNgn(b))}`}
            </button>
            <p className="hm-trip-secure">Secure checkout by Paystack</p>
          </>
        )}
        {next.action === 'refresh' && (
          <button type="button" onClick={onRefresh} className="hm-btn hm-btn-ghost hm-btn-block" aria-describedby={headingId}>
            <RefreshCcw size={16} aria-hidden="true" /> Refresh status
          </button>
        )}
        {next.action === 'guide' && (
          <button type="button" onClick={onGuide} className="hm-btn hm-btn-primary hm-btn-block" aria-describedby={headingId}>
            <Compass size={18} aria-hidden="true" /> Arrival guide
          </button>
        )}
        {next.action === 'feedback' && (
          <button type="button" onClick={onFeedback} className="hm-btn hm-btn-ghost hm-btn-block" aria-describedby={headingId}>
            <MessageSquarePlus size={16} aria-hidden="true" /> Leave feedback
          </button>
        )}
        {next.action === 'find' && (
          <Link href={findStaysHref(b, nowMs)} className="hm-btn hm-btn-ghost hm-btn-block" aria-describedby={headingId}>
            <Search size={16} aria-hidden="true" /> Find another stay
          </Link>
        )}

        <details className="hm-trip-more">
          <summary>More<span className="hm-sr-only"> for {title}, {b.reference}</span> <ChevronDown size={16} aria-hidden="true" /></summary>
          <ul>
            {canAskTime && <li><button type="button" disabled={busy} onClick={onMoreTime}>Ask for 30 more minutes</button></li>}
            {hasStayFile && <li><Link href={`/account/bookings/${encodeURIComponent(b.reference)}/stay-file`}>Open Stay File</Link></li>}
            {canReport && <li><Link href={`/account/issues?bookingId=${encodeURIComponent(b.id)}`}>Report an issue</Link></li>}
            {canCancel && <li><button type="button" data-danger disabled={busy} onClick={onCancel}>Cancel request</button></li>}
            <li className="hm-trip-ref">Reference <span>{b.reference}</span></li>
            {b.payment_reference && <li className="hm-trip-ref">Payment <span>{b.payment_reference}</span></li>}
          </ul>
        </details>
      </div>
    </article>
  );
}
