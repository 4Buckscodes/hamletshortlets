'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { ActivityChart, type DayPoint } from './PerformanceCharts';
import { MonthCalendar, nightsOf } from './MonthCalendar';
import './performance-charts.css';
import './calendar-desk.css';
import './overview-extras.css';

/** Real activity for the last 7 or 30 days plus this month's availability for one stay. */
export function OverviewExtras({ propertyId }: { propertyId: string }) {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [days, setDays] = useState<7 | 30>(7);
  const [series, setSeries] = useState<DayPoint[] | null>(null);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [booked, setBooked] = useState<Set<string>>(new Set());
  const today = new Date().toISOString().slice(0, 10);
  const month = `${today.slice(0, 7)}-01`;

  useEffect(() => {
    if (!db) return;
    let live = true;
    void (async () => {
      const { data, error } = await db.rpc('get_my_share_activity_daily', { window_days: days });
      if (!live) return;
      setSeries(
        error || !Array.isArray(data)
          ? null
          : (data as Array<{ day: string; shares: number | string; visits: number | string }>).map(r => ({
              day: String(r.day).slice(0, 10),
              shares: Number(r.shares) || 0,
              visits: Number(r.visits) || 0,
            })),
      );
    })();
    return () => { live = false; };
  }, [db, days]);

  useEffect(() => {
    if (!db) return;
    let live = true;
    void (async () => {
      const [b, s] = await Promise.all([
        db.from('property_availability_blocks').select('start_date,end_date').eq('property_id', propertyId).gte('end_date', today),
        db.from('bookings').select('check_in,check_out').eq('property_id', propertyId).in('status', ['awaiting_payment', 'confirmed']).gte('check_out', today),
      ]);
      if (!live) return;
      const bl = new Set<string>();
      for (const r of (b.data || []) as Array<{ start_date: string; end_date: string }>) nightsOf(r.start_date, r.end_date).forEach(n => bl.add(n));
      const bk = new Set<string>();
      for (const r of (s.data || []) as Array<{ check_in: string; check_out: string }>) nightsOf(r.check_in, r.check_out).forEach(n => bk.add(n));
      setBlocked(bl);
      setBooked(bk);
    })();
    return () => { live = false; };
  }, [db, propertyId, today]);

  const total = (series || []).reduce((n, p) => ({ visits: n.visits + p.visits, shares: n.shares + p.shares }), { visits: 0, shares: 0 });
  const hasData = total.visits > 0 || total.shares > 0;

  return (
    <section className="ox-row" aria-label="Activity and availability">
      <div className="ox-card">
        <div className="ox-head">
          <div>
            <h2>Your share activity</h2>
            <p>{total.visits} link {total.visits === 1 ? 'visit' : 'visits'} · {total.shares} {total.shares === 1 ? 'share' : 'shares'}, last {days} days</p>
          </div>
          <div className="ox-toggle" role="group" aria-label="Period">
            {([7, 30] as const).map(d => (
              <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'is-active' : ''} onClick={() => setDays(d)}>{d}D</button>
            ))}
          </div>
        </div>
        {series && hasData ? (
          <ActivityChart points={series} />
        ) : (
          <p className="ox-empty">
            {series ? 'Nothing yet. Share your stay and visits to your link will show up here.' : 'Activity is unavailable right now.'}{' '}
            <Link href="/partners/marketing">Open Share &amp; Studio</Link>
          </p>
        )}
      </div>
      <div className="ox-card">
        <div className="ox-head">
          <div>
            <h2>Availability this month</h2>
            <p>Open, blocked and guest nights for your stay</p>
          </div>
          <Link href="/partners/availability" className="ox-link">Manage</Link>
        </div>
        <MonthCalendar month={month} today={today} blocked={blocked} booked={booked} canPrev={false} canNext={false} disabled onPrev={() => {}} onNext={() => {}} onToggle={() => {}} />
      </div>
    </section>
  );
}
