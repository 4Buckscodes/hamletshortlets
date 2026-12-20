'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import '@/components/admin/admin-desk.css';

export default function AdminOverviewPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({
    pendingProperties: 0,
    approvedProperties: 0,
    pendingPartners: 0,
    activeBookings: 0,
    openIssues: 0,
    pendingLedger: 0,
    flaggedLedger: 0,
    cautionReviews: 0,
    refundsPending: 0,
  });
  const [sweeping, setSweeping] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Admin console is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin');
      return;
    }
    const { data: profile } = await db
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role !== 'admin') {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);

    const [propPending, propLive, partnerPending, bookingsActive, issuesOpen, ledgerPending, ledgerFlagged, cautionReviews, refundsPending] =
      await Promise.all([
        db
          .from('properties')
          .select('id', { count: 'exact', head: true })
          .in('status', ['submitted', 'pending_review']),
        db
          .from('properties')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved'),
        db
          .from('partner_applications')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending'),
        db
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .in('status', ['requested', 'checking', 'awaiting_payment', 'confirmed']),
        db
          .from('booking_issues')
          .select('id', { count: 'exact', head: true })
          .in('status', ['open', 'assigned', 'investigating', 'escalated']),
        db
          .from('booking_payment_records')
          .select('id', { count: 'exact', head: true })
          .eq('payout_status', 'pending'),
        db
          .from('booking_payment_records')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'flagged'),
        db
          .from('booking_caution_deposits')
          .select('id', { count: 'exact', head: true })
          .in('status', ['due', 'received', 'inspection_pending', 'disputed']),
        db
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .or('refund_status.eq.pending_review,status.eq.no_show'),
      ]);

    setCounts({
      pendingProperties: propPending.count || 0,
      approvedProperties: propLive.count || 0,
      pendingPartners: partnerPending.count || 0,
      activeBookings: bookingsActive.count || 0,
      openIssues: issuesOpen.count || 0,
      pendingLedger: ledgerPending.count || 0,
      flaggedLedger: ledgerFlagged.count || 0,
      cautionReviews: cautionReviews.count || 0,
      refundsPending: refundsPending.count || 0,
    });
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const today = new Date().toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' });
  const queues = [
    { label: 'Listings to review', count: counts.pendingProperties, hint: `${counts.approvedProperties} live`, href: '/admin/properties', alert: true },
    { label: 'Partner applications', count: counts.pendingPartners, hint: 'Pending review', href: '/admin/partners', alert: true },
    { label: 'Active bookings & holds', count: counts.activeBookings, hint: 'Active requests & stays', href: '/admin/bookings', alert: false },
    { label: 'Open support issues', count: counts.openIssues, hint: 'Open reports', href: '/admin/issues', alert: true },
    { label: 'Ledger & deposits', count: counts.pendingLedger, hint: 'Pending reconciliation', href: '/admin/settlements', alert: true },
    { label: 'Payment exceptions & caution reviews', count: counts.flaggedLedger + counts.cautionReviews, hint: `${counts.flaggedLedger} flagged payments · ${counts.cautionReviews} deposits to review`, href: '/admin/settlements', alert: true },
    { label: 'Refund / no-show reviews', count: counts.refundsPending, hint: 'Cancellations, disputes and no-shows', href: '/admin/bookings', alert: true },
  ];
  const attention = queues.filter(q => q.alert && q.count > 0).map(q => ({ ...q }));

  async function sweepOverdueHolds() {
    if (!db) return;
    if (!window.confirm('Release every awaiting-payment hold that is past its payment deadline and 15-minute verification grace? Guests on those holds lose the dates.')) return;
    setSweeping(true);
    setError('');
    setNotice('');
    try {
      const { data, error: rpcError } = await db.rpc('expire_overdue_bookings');
      if (rpcError) throw new Error(rpcError.message);
      setNotice(`Swept overdue payment holds (${Number(data || 0)} expired).`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not run expiry sweep.');
    } finally {
      setSweeping(false);
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <header className="ad-head">
          <p className="eyebrow">{today}</p>
          <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
            {allowed && attention.length === 0 ? <>Everything is <em>in order.</em></> : <>Marketplace operations, <em>at a glance.</em></>}
          </h1>
          {allowed && (
            <p className="mt-2 max-w-2xl text-sm text-ink-600">
              {attention.length === 0
                ? 'Nothing is waiting on you right now. Queues below stay live.'
                : `${attention.reduce((n, a) => n + a.count, 0)} items across ${attention.length} ${attention.length === 1 ? 'queue need' : 'queues need'} you.`}
            </p>
          )}
        </header>

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Checking administrator access…</p>
        ) : !allowed ? (
          <div
            role="alert"
            className="mt-8 max-w-xl rounded-3xl border border-red-200 bg-white p-6 text-sm text-red-900"
          >
            Administrator permissions are required to access HAMLET operations queues.
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {error && (
              <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
                {notice}
              </p>
            )}

            {attention.length > 0 && (
              <section className="ad-attn" aria-label="Needs your attention">
                <h2>Needs your attention</h2>
                <ul>
                  {attention.map(item => (
                    <li key={item.label}>
                      <Link href={item.href}>
                        <b>{item.count}</b>
                        <span>{item.label}<small>{item.hint}</small></span>
                        <i aria-hidden="true">›</i>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="All queues">
              <h2 className="ad-h">All queues</h2>
              <div className="ad-grid">
                {queues.map(q => (
                  <Link key={q.label} href={q.href} className={`ad-tile${q.count > 0 && q.alert ? ' is-attn' : ''}`}>
                    <span className="ad-tile-label">{q.label}</span>
                    <p className="ad-tile-num">{q.count}</p>
                    <p className="ad-tile-hint">{q.hint}</p>
                  </Link>
                ))}
                <Link href="/admin/audit" className="ad-tile">
                  <span className="ad-tile-label">Accounts &amp; audit</span>
                  <p className="ad-tile-text">Directory and audit log</p>
                  <p className="ad-tile-hint">Who did what, and when</p>
                </Link>
              </div>
            </section>

            <aside className="ad-paper">
              <div>
                <h2>Unpaid 2-hour booking holds</h2>
                <p>These expire automatically every 5 minutes after the deadline and a 15-minute grace. Run the sweep now if needed.</p>
              </div>
              <button type="button" disabled={sweeping} onClick={() => void sweepOverdueHolds()}>
                {sweeping ? 'Sweeping…' : 'Sweep overdue holds'}
              </button>
            </aside>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
