'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { ActivityChart, type DayPoint } from './PerformanceCharts';
import './performance-charts.css';
import './overview-extras.css';

/** Real share activity for the last 7 or 30 days. */
export function OverviewExtras() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [days, setDays] = useState<7 | 30>(7);
  const [series, setSeries] = useState<DayPoint[] | null>(null);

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

  const total = (series || []).reduce((n, p) => ({ visits: n.visits + p.visits, shares: n.shares + p.shares }), { visits: 0, shares: 0 });
  const hasData = total.visits > 0 || total.shares > 0;

  return (
    <section className="ox-card" aria-label="Share activity">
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
    </section>
  );
}
