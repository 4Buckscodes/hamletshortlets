'use client';

import { useCallback, useEffect, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { Button, Card } from '@/components/ui';

type RayPropRequest = {
  id: string;
  reference: string;
  property_title: string;
  location_label: string | null;
  check_in: string;
  check_out: string;
  guest_count: number;
  status: string;
  availability_status: 'available' | 'unavailable' | 'needs_confirmation';
  operator_note: string | null;
  created_at: string;
  updated_at: string;
};

function stayDates(checkIn: string, checkOut: string) {
  const format = (value: string) => new Date(value + 'T00:00:00Z').toLocaleDateString('en-NG', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  return format(checkIn) + ' to ' + format(checkOut);
}

export function RayPropBookingQueue() {
  const [requests, setRequests] = useState<RayPropRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const db = getBrowserSupabase();
    if (!db) {
      setError('Partner workspace is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data, error: rpcError } = await db.rpc('partner_list_rayprop_booking_requests');
    if (rpcError) {
      setError('RayProp booking requests could not be loaded. ' + rpcError.message);
    } else {
      setRequests((data || []) as RayPropRequest[]);
      setError('');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function respond(request: RayPropRequest, availability: 'available' | 'unavailable') {
    const db = getBrowserSupabase();
    if (!db) return;
    setBusyId(request.id);
    setError('');
    setNotice('');
    const { error: rpcError } = await db.rpc('partner_respond_rayprop_booking_request', {
      target_request_id: request.id,
      requested_availability: availability,
      response_note: notes[request.id]?.trim() || null,
    });
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setNotice(request.reference + ': availability response recorded. HAMLET will handle the guest communication and next booking step.');
      setNotes(current => ({ ...current, [request.id]: '' }));
      await load();
    }
    setBusyId('');
  }

  const pending = requests.filter(request => request.availability_status === 'needs_confirmation');

  return (
    <section className="mt-10 space-y-4" aria-labelledby="rayprop-queue-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Provider booking desk</p>
          <h2 id="rayprop-queue-heading" className="serif mt-2 text-2xl font-medium text-ink-900 sm:text-3xl">
            RayProp booking requests
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            Confirm whether the listed property is available for the requested dates. This response does not confirm a guest reservation or trigger payment.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>
      </div>

      {error && <p role="alert" className="hm-notice hm-notice-bad">{error}</p>}
      {notice && <p role="status" className="hm-notice hm-notice-ok">{notice}</p>}
      {!loading && <p className="text-xs text-ink-600">{pending.length} awaiting your availability response · {requests.length} total assigned requests</p>}

      {loading ? (
        <p className="text-sm text-ink-600">Loading RayProp requests…</p>
      ) : requests.length === 0 ? (
        <Card className="bk-empty-card">
          <h3>No RayProp requests assigned</h3>
          <p>New RayProp booking requests will appear here when this account is assigned as HAMLET’s RayProp partner contact.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {requests.map(request => (
            <Card key={request.id} as="article" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="bk-ref">{request.reference}</span>
                  <h3 className="bk-title mt-2">{request.property_title}</h3>
                  <p className="bk-meta">{request.location_label || 'Location not supplied'} · {stayDates(request.check_in, request.check_out)} · {request.guest_count} {request.guest_count === 1 ? 'guest' : 'guests'}</p>
                </div>
                <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold">
                  {request.availability_status === 'needs_confirmation'
                    ? 'Awaiting response'
                    : request.availability_status === 'available' ? 'Available' : 'Unavailable'}
                </span>
              </div>
              {request.operator_note && (
                <p className="bk-note"><strong>Latest provider note:</strong> {request.operator_note}</p>
              )}
              {request.availability_status === 'needs_confirmation' ? (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-ink-700" htmlFor={'rayprop-note-' + request.id}>Optional note for HAMLET</label>
                  <textarea
                    id={'rayprop-note-' + request.id}
                    value={notes[request.id] || ''}
                    onChange={event => setNotes(current => ({ ...current, [request.id]: event.target.value }))}
                    maxLength={500}
                    rows={2}
                    className="w-full rounded-xl border border-line bg-white p-3 text-sm text-ink-900"
                    placeholder="Add a short note about the dates or property…"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busyId === request.id} onClick={() => void respond(request, 'available')}>
                      Confirm available
                    </Button>
                    <Button variant="ghost" disabled={busyId === request.id} onClick={() => void respond(request, 'unavailable')}>
                      Mark unavailable
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-600">Response recorded. Contact HAMLET if the availability needs to be corrected.</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
