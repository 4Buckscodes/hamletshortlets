'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { triggerBookingNotificationDispatchBestEffort } from '@/lib/next-supabase';
import type { PartnerBooking } from '@/lib/partnerRequests';

/** Tells the side menu to count waiting requests again. */
export const BOOKINGS_CHANGED = 'hamlet:partner-bookings-changed';

export type ReplyStatus = 'awaiting_payment' | 'declined' | 'completed' | 'no_show';
export type ReplyTarget = { booking: PartnerBooking; nextStatus: ReplyStatus };
export type BookingReplies = ReturnType<typeof useBookingReplies>;

/**
 * Every answer a partner can give to a booking, with the checks that go with it.
 * The overview and the booking requests page both use this, so they cannot drift apart.
 */
export function useBookingReplies(db: SupabaseClient | null, reload: () => Promise<void>) {
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [target, setTarget] = useState<ReplyTarget | null>(null);
  const [note, setNote] = useState('');

  function begin(id: string) {
    setError('');
    setNotice('');
    setBusyId(id);
  }

  async function transition(booking: PartnerBooking, nextStatus: string, noteText: string) {
    if (!db) return;
    begin(booking.id);
    try {
      // Check for holds, confirmed stays or calendar blocks before opening a 2-hour payment hold.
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
      const guest = booking.profiles?.full_name || 'The guest';
      setNotice(
        {
          awaiting_payment: `Accepted. ${guest} has 2 hours to pay, and the dates are held until then.`,
          declined: `Declined. ${guest} will get your reason by email.`,
          checking: `${guest} can see you are checking the dates.`,
          completed: `${booking.reference} marked as completed.`,
          no_show: `No-show recorded for ${booking.reference}.`,
        }[nextStatus] ?? `Booking ${booking.reference} updated.`,
      );
      setTarget(null);
      setNote('');
      window.dispatchEvent(new Event(BOOKINGS_CHANGED));
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update booking status.');
    } finally {
      setBusyId('');
    }
  }

  async function decideExtension(booking: PartnerBooking, approve: boolean) {
    if (!db) return;
    if (
      !window.confirm(
        approve
          ? `Give the guest on ${booking.reference} 30 more minutes to pay? The dates stay held until the new deadline.`
          : `Decline more time on ${booking.reference}? The current payment deadline stays.`,
      )
    )
      return;
    begin(booking.id);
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
      window.dispatchEvent(new Event(BOOKINGS_CHANGED));
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not record your decision.');
    } finally {
      setBusyId('');
    }
  }

  function submit() {
    if (!target) return;
    if (target.nextStatus === 'declined' && note.trim().length < 4) {
      setError('Add a short reason. The guest will see it.');
      return;
    }
    void transition(target.booking, target.nextStatus, note);
  }

  return {
    busyId,
    error,
    notice,
    target,
    note,
    setNote,
    submit,
    decideExtension,
    ask(booking: PartnerBooking, nextStatus: ReplyStatus) {
      setError('');
      setNote('');
      setTarget({ booking, nextStatus });
    },
    close() {
      setError('');
      setTarget(null);
    },
    markChecking: (booking: PartnerBooking) => transition(booking, 'checking', 'Partner is checking calendar availability.'),
  };
}
