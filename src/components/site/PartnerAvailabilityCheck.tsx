'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui';
import { lagosIsoDateOffset } from '@/lib/pricing';

export function PartnerAvailabilityCheck({ listingId }: { listingId: string }) {
  const today = useMemo(() => lagosIsoDateOffset(0), []);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ available: boolean | null; status: string | null } | null>(null);
  const [error, setError] = useState('');

  async function check() {
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!baseUrl || !key) {
      setError('Availability checking is not configured yet.');
      return;
    }
    setChecking(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch(`${baseUrl}/functions/v1/rayprop-availability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
        body: JSON.stringify({ listing_id: listingId, check_in: checkIn, check_out: checkOut }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || 'Could not check availability.');
      setResult({
        available: typeof payload.available === 'boolean' ? payload.available : null,
        status: typeof payload.status === 'string' ? payload.status : null,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check availability.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="hm-card" style={{ padding: 20, display: 'grid', gap: 12 }} aria-labelledby="partner-availability-title">
      <div>
        <p className="hm-label">Plan your dates</p>
        <h2 id="partner-availability-title" className="hm-h3">Check availability</h2>
        <p className="hm-meta">This is a preliminary provider check, not a confirmed reservation.</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label className="hm-field">
          <span className="hm-field-label">Check-in</span>
          <input className="hm-input" type="date" min={today} value={checkIn} onChange={e => { setCheckIn(e.target.value); setResult(null); }} />
        </label>
        <label className="hm-field">
          <span className="hm-field-label">Check-out</span>
          <input className="hm-input" type="date" min={checkIn || today} value={checkOut} onChange={e => { setCheckOut(e.target.value); setResult(null); }} />
        </label>
      </div>
      <Button block disabled={!checkIn || !checkOut || checkOut <= checkIn || checking} onClick={() => void check()}>
        {checking ? 'Checking dates…' : 'Check these dates'}
      </Button>
      {error ? <p role="alert" className="hm-field-error">{error}</p> : null}
      {result ? <p role="status" className="hm-meta">
        {result.available === true ? 'The provider reports these dates as available. A quote and confirmation are still required.' : result.available === false ? 'The provider reports these dates as unavailable.' : `Provider response received${result.status ? `: ${result.status}` : ''}. Please request a quote before treating the dates as confirmed.`}
      </p> : null}
    </section>
  );
}
