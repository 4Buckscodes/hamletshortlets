'use client';

import { CalendarDays, Moon, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { StatusPill } from '@/components/ui/StatusPill';
import { Button } from '@/components/ui';
import { statusEntry } from '@/lib/statusLabels';
import {
  askedAgo,
  formatStayDates,
  hasPendingExtension,
  lagosClock,
  lagosTime,
  minutesLeft,
  naira,
  nightsBetween,
  type PartnerBooking,
} from '@/lib/partnerRequests';
import type { BookingReplies } from './useBookingReplies';
import './request-card.css';

/** One booking as the partner sees it: who, when, what they earn, then the answer. */
export function PartnerRequestCard({
  booking: b,
  replies,
  nowMs,
  focused = false,
  as: Heading = 'h2',
  children,
}: {
  booking: PartnerBooking;
  replies: BookingReplies;
  nowMs: number;
  focused?: boolean;
  as?: 'h2' | 'h3';
  /** Extra actions for this booking, below the answer. */
  children?: ReactNode;
}) {
  const nights = nightsBetween(b.check_in, b.check_out);
  const moreTime = hasPendingExtension(b, nowMs);
  const canAnswer = ['requested', 'checking'].includes(b.status);
  const busy = replies.busyId === b.id;
  const guest = b.profiles?.full_name || 'Verified guest';
  const asked = canAnswer ? askedAgo(b.created_at, nowMs) : '';
  const deposit = Number(b.refundable_deposit);

  return (
    <article id={`booking-${b.id}`} className={`rq-card${focused ? ' is-focused' : ''}`}>
      <div className="rq-top">
        <div>
          <Heading className="rq-guest">{guest}</Heading>
          <p className="rq-stay">{b.properties?.title || 'Assigned property'}</p>
        </div>
        {moreTime ? (
          <span className="rq-asked is-urgent">{minutesLeft(b.payment_deadline, nowMs)} min left</span>
        ) : canAnswer ? (
          <span className="rq-asked">{b.status === 'checking' ? 'You are checking' : asked && `Asked ${asked}`}</span>
        ) : (
          <StatusPill tone={statusEntry(b.status).tone}>{statusEntry(b.status).label}</StatusPill>
        )}
      </div>

      <ul className="rq-facts">
        <li><CalendarDays size={16} aria-hidden="true" />{formatStayDates(b.check_in, b.check_out)}</li>
        {nights > 0 && <li><Moon size={16} aria-hidden="true" />{nights}<span className="hm-sr-only"> {nights === 1 ? 'night' : 'nights'}</span></li>}
        <li><UsersRound size={16} aria-hidden="true" />{b.guest_count}<span className="hm-sr-only"> {b.guest_count === 1 ? 'guest' : 'guests'}</span></li>
      </ul>

      {b.special_requests && <p className="rq-note"><span className="hm-sr-only">Guest note: </span>“{b.special_requests}”</p>}

      <div className="rq-money">
        <p><b className="hm-money">{naira(b.accommodation_subtotal)}</b> your rate{nights > 0 && <>, {nights} {nights === 1 ? 'night' : 'nights'}</>}</p>
        <small>
          Guest pays {naira(b.guest_total)}
          {deposit > 0 && <> plus {naira(deposit)} refundable deposit</>} · <span>{b.reference}</span>
        </small>
      </div>

      {b.status === 'awaiting_payment' && b.payment_deadline && !moreTime && Date.parse(b.payment_deadline) > nowMs && (
        <p className="rq-line">Dates held until <b>{lagosTime(b.payment_deadline)}</b>, Lagos time.</p>
      )}

      {moreTime && (
        <>
          <p className="rq-line">
            <b>Asks for 30 more minutes to pay.</b> The hold ends at {lagosClock(b.payment_deadline as string)}.
          </p>
          <div className="rq-actions">
            <Button disabled={busy} onClick={() => void replies.decideExtension(b, true)}>Give 30 more minutes</Button>
            <Button variant="ghost" disabled={busy} onClick={() => void replies.decideExtension(b, false)}>Decline</Button>
          </div>
        </>
      )}

      {canAnswer && (
        <div className="rq-actions">
          <Button disabled={busy} aria-label={`Accept ${guest}'s request`} onClick={() => replies.ask(b, 'awaiting_payment')}>Accept</Button>
          <Button variant="ghost" disabled={busy} aria-label={`Decline ${guest}'s request`} onClick={() => replies.ask(b, 'declined')}>Decline</Button>
          {b.status === 'requested' && (
            <button type="button" className="rq-quiet" disabled={busy} onClick={() => void replies.markChecking(b)}>
              I&apos;m checking the dates
            </button>
          )}
        </div>
      )}
      {children}
    </article>
  );
}
