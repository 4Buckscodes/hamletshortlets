'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, CalendarCheck, ChevronRight, ClipboardCheck, LifeBuoy, MessagesSquare, Scale, Undo2, UserPlus, type LucideIcon } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import '@/components/admin/admin-desk.css';

const NO_COUNTS = {
  pendingProperties: 0,
  approvedProperties: 0,
  pendingPartners: 0,
  activeBookings: 0,
  openIssues: 0,
  teamMessages: 0,
  pendingLedger: 0,
  flaggedLedger: 0,
  cautionReviews: 0,
  refundsPending: 0,
};
type CountKey = keyof typeof NO_COUNTS;

/** A number, or null when the check failed: a failed check must never read as an empty queue. */
type Count = number | null;
type Queue = { label: string; count: Count; hint: string; href: string; icon: LucideIcon };

export default function AdminOverviewPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<Record<CountKey, Count>>(NO_COUNTS);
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

    const [propPending, propLive, partnerPending, bookingsActive, issuesOpen, ledgerPending, ledgerFlagged, cautionReviews, refundsPending, messagesWaiting] =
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
        db
          .from('team_messages')
          .select('id', { count: 'exact', head: true })
          .in('status', ['new', 'drafting']),
      ]);

    const read = (result: { count: number | null; error: unknown }): Count => (result.error ? null : result.count ?? 0);
    setCounts({
      pendingProperties: read(propPending),
      approvedProperties: read(propLive),
      pendingPartners: read(partnerPending),
      activeBookings: read(bookingsActive),
      openIssues: read(issuesOpen),
      teamMessages: read(messagesWaiting),
      pendingLedger: read(ledgerPending),
      flaggedLedger: read(ledgerFlagged),
      cautionReviews: read(cautionReviews),
      refundsPending: read(refundsPending),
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
  const sum = (a: Count, b: Count): Count => (a === null || b === null ? null : a + b);
  // In order of who is waiting: guests with a problem, money, then listings and partners.
  const queues: Queue[] = [
    { label: 'Support issues', count: counts.openIssues, hint: 'Guests or partners with a problem', href: '/admin/issues', icon: LifeBuoy },
    { label: 'Messages from Horatio', count: counts.teamMessages, hint: 'Customers waiting for a reply', href: '/admin/boardroom', icon: MessagesSquare },
    { label: 'Refunds and no-shows', count: counts.refundsPending, hint: 'Cancellations, disputes and no-shows', href: '/admin/bookings', icon: Undo2 },
    { label: 'Payments and deposits', count: sum(counts.flaggedLedger, counts.cautionReviews), hint: `${counts.flaggedLedger ?? '–'} flagged ${counts.flaggedLedger === 1 ? 'payment' : 'payments'} · ${counts.cautionReviews ?? '–'} ${counts.cautionReviews === 1 ? 'deposit' : 'deposits'} to review`, href: '/admin/settlements', icon: Scale },
    { label: 'Listings to review', count: counts.pendingProperties, hint: `${counts.approvedProperties ?? '–'} live now`, href: '/admin/properties', icon: ClipboardCheck },
    { label: 'Partner applications', count: counts.pendingPartners, hint: 'People waiting to join', href: '/admin/partners', icon: UserPlus },
    { label: 'Payouts to record', count: counts.pendingLedger, hint: 'Pending in the ledger', href: '/admin/settlements', icon: Banknote },
  ];
  const waiting = queues.filter(q => q.count === null || q.count > 0);
  const clear = queues.filter(q => q.count === 0);
  const total = waiting.reduce((n, q) => n + (q.count ?? 0), 0);

  async function sweepOverdueHolds() {
    if (!db) return;
    if (!window.confirm('Release every awaiting-payment hold that is past its payment deadline and 15-minute verification grace? Guests on those holds lose the dates.')) return;
    setSweeping(true);
    setError('');
    setNotice('');
    try {
      const { data, error: rpcError } = await db.rpc('expire_overdue_bookings');
      if (rpcError) throw new Error(rpcError.message);
      setNotice(`Overdue payment holds released: ${Number(data || 0)}.`);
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
          {/* Dated once loaded: the page is built ahead, on another day. */}
          <p className="eyebrow">{loading ? 'Operations' : today}</p>
          <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
            {!allowed ? 'Admin' : waiting.length === 0 ? 'Everything is in order.' : total > 0 ? `${total} ${total === 1 ? 'thing needs' : 'things need'} you.` : 'Some checks did not load.'}
          </h1>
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
          <div className="ad-overview">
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

            {waiting.length > 0 && <QueueList label="Waiting for you" queues={waiting} />}

            <section aria-label="In progress">
              <ul className="ad-queues">
                <li>
                  <Link href="/admin/bookings">
                    <CalendarCheck size={20} aria-hidden="true" />
                    <span>Bookings in progress<small>Requests, payment holds and confirmed stays</small></span>
                    <b>{counts.activeBookings ?? '–'}</b>
                    <ChevronRight size={18} aria-hidden="true" />
                  </Link>
                </li>
              </ul>
            </section>

            {clear.length > 0 && (
              <details className="ad-clear">
                <summary>{clear.length === 1 ? '1 queue is clear' : `${clear.length} queues are clear`}</summary>
                <QueueList label="Clear queues" queues={clear} />
              </details>
            )}

            <aside className="ad-sweep">
              <div>
                <h2>Unpaid holds</h2>
                <p>Released automatically every 5 minutes, 15 minutes after the payment deadline.</p>
              </div>
              <button type="button" className="ad-btn" disabled={sweeping} onClick={() => void sweepOverdueHolds()}>
                {sweeping ? 'Releasing…' : 'Release overdue holds now'}
              </button>
            </aside>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function QueueList({ label, queues }: { label: string; queues: Queue[] }) {
  return (
    <ul className="ad-queues" aria-label={label}>
      {queues.map(q => (
        <li key={q.label}>
          <Link href={q.href}>
            <q.icon size={20} aria-hidden="true" />
            <span>{q.label}<small>{q.count === null ? 'Could not load this count. Open it to check.' : q.hint}</small></span>
            <b>{q.count ?? '–'}</b>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
