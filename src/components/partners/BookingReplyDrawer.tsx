'use client';

import type { FormEvent } from 'react';
import { FIELD_INPUT_CLASS, FocusedDrawer, FormField } from '@/components/forms/ProgressiveFormPrimitives';
import { Button } from '@/components/ui';
import { formatStayDates, naira, nightsBetween } from '@/lib/partnerRequests';
import type { BookingReplies, ReplyStatus } from './useBookingReplies';

const COPY: Record<ReplyStatus, { title: string; submit: string }> = {
  awaiting_payment: { title: 'Accept this request?', submit: 'Accept & request payment' },
  declined: { title: 'Why are you declining?', submit: 'Decline request' },
  completed: { title: 'Mark stay completed', submit: 'Mark stay completed' },
  no_show: { title: 'Record guest no-show', submit: 'Record guest no-show' },
};

const DECLINE_REASONS = ['These dates are already booked.', 'The home is being repaired.', 'Too many guests for this home.'];

/** Second and last step of an answer: what it means, then one button. */
export function BookingReplyDrawer({ replies }: { replies: BookingReplies }) {
  const { target, note, setNote, busyId } = replies;
  const b = target?.booking;
  const declining = target?.nextStatus === 'declined';
  const accepting = target?.nextStatus === 'awaiting_payment';
  const nights = b ? nightsBetween(b.check_in, b.check_out) : 0;

  const noteField = (
    <FormField label={declining ? 'Reason the guest will see' : accepting ? 'Note for the guest' : 'Note for the booking record'} optional={!declining}>
      {fieldProps => (
        <textarea
          {...fieldProps}
          rows={declining ? 2 : 3}
          maxLength={500}
          required={declining}
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder={declining ? 'Pick one above or write your own' : 'Optional'}
          className={`${FIELD_INPUT_CLASS} resize-y`}
        />
      )}
    </FormField>
  );

  return (
    <FocusedDrawer
      error={replies.error}
      open={Boolean(target)}
      title={target ? COPY[target.nextStatus].title : 'Respond to booking'}
      subtitle={b ? `${b.profiles?.full_name || 'Verified guest'} · ${b.properties?.title || 'Stay'}` : undefined}
      onClose={replies.close}
    >
      {target && b && (
        <form
          className="rq-form"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            replies.submit();
          }}
        >
          <p className="rq-form-when">
            {formatStayDates(b.check_in, b.check_out)} · {nights} {nights === 1 ? 'night' : 'nights'} · {b.guest_count} {b.guest_count === 1 ? 'guest' : 'guests'}
          </p>
          {accepting && (
            <>
              <dl className="hm-accept-summary">
                <div><dt>Your rate for this stay</dt><dd className="hm-money">{naira(b.accommodation_subtotal)}</dd></div>
                <div><dt>Stay total (fees included)</dt><dd className="hm-money">{naira(b.guest_total)}</dd></div>
                {Number(b.refundable_deposit) > 0 && (
                  <div><dt>Refundable caution deposit</dt><dd className="hm-money">{naira(b.refundable_deposit)}</dd></div>
                )}
              </dl>
              <p className="rq-form-help">
                The dates are held for 2 hours while the guest pays. If they don&apos;t pay in time, the dates open again. They can ask you once for 30 more minutes.
              </p>
            </>
          )}
          {declining && (
            <div className="rq-reasons" data-initial-focus="" role="group" aria-label="Common reasons">
              {DECLINE_REASONS.map(reason => (
                <button key={reason} type="button" aria-pressed={note === reason} onClick={() => setNote(reason)}>
                  {reason.replace(/\.$/, '')}
                </button>
              ))}
            </div>
          )}
          {accepting ? (
            <details className="rq-add-note">
              <summary>Add a note</summary>
              {noteField}
            </details>
          ) : (
            noteField
          )}
          {/* Accepting opens on its button, so the phone keyboard does not cover it. */}
          <div data-initial-focus={accepting ? '' : undefined} className="rq-submit">
            <Button type="submit" block disabled={Boolean(busyId)}>
              {busyId ? 'Sending…' : COPY[target.nextStatus].submit}
            </Button>
          </div>
        </form>
      )}
    </FocusedDrawer>
  );
}
