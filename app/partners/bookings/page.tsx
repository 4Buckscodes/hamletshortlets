'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { lagosDate, PARTNER_BOOKING_SELECT, partnerBookingGroup, sortNeedsReply, type PartnerBooking } from '@/lib/partnerRequests';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { Button, Card } from '@/components/ui';
import '@/components/partners/bookings.css';
import '@/components/partners/bookings-desk.css';
import { BookingReplyDrawer } from '@/components/partners/BookingReplyDrawer';
import { PartnerRequestCard } from '@/components/partners/PartnerRequestCard';
import { useBookingReplies } from '@/components/partners/useBookingReplies';
import { RayPropBookingQueue } from '@/components/partners/RayPropBookingQueue';

const TAB_LABEL = { all: 'All', needs: 'Needs reply', upcoming: 'Upcoming', past: 'Archived' } as const;

const EMPTY_COPY: Record<string, { title: string; text: string }> = {
  needs: { title: 'Nothing needs your reply.', text: 'You are fully caught up. New requests land here the moment a guest asks about your stay.' },
  upcoming: { title: 'No confirmed stays yet.', text: 'When you accept a request and the guest pays, the stay appears here with check-in details.' },
  past: { title: 'Nothing archived yet.', text: 'Declined, expired and finished stays collect here so your inbox stays calm.' },
  all: { title: 'Nothing here right now.', text: 'Requests will show up here as guests ask about your stays.' },
};

export default function PartnerBookingsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'needs' | 'upcoming' | 'past' | 'all' | null>(null);
  // Ticks every 30 seconds so a request stops showing once its deadline passes.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = lagosDate(nowMs);
  const groupOf = (b: PartnerBooking) => partnerBookingGroup(b, nowMs, today);
  const needsCount = bookings.filter(b => groupOf(b) === 'needs').length;
  const counts = {
    all: bookings.length,
    needs: needsCount,
    upcoming: bookings.filter(b => groupOf(b) === 'upcoming').length,
    past: bookings.filter(b => groupOf(b) === 'past').length,
  };
  // Open on what needs the partner, oldest request first.
  // Email links arrive as /partners/bookings?booking=<reference or id>: open on that request.
  const [focusRef] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('booking') || '',
  );
  const focusedBooking = focusRef ? bookings.find(b => b.reference === focusRef || b.id === focusRef) : undefined;
  const activeFilter = filter ?? (focusedBooking ? groupOf(focusedBooking) : needsCount > 0 ? 'needs' : 'all');
  useEffect(() => {
    if (focusedBooking) document.getElementById(`booking-${focusedBooking.id}`)?.scrollIntoView({ block: 'center' });
  }, [focusedBooking?.id, activeFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleBookings = useMemo(() => {
    const list = activeFilter === 'all' ? bookings : bookings.filter(b => groupOf(b) === activeFilter);
    return activeFilter === 'needs' ? sortNeedsReply(list, nowMs) : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, activeFilter, nowMs]);

  const load = useCallback(async () => {
    if (!db) {
      setError('Partner bookings are not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/bookings');
      return;
    }
    const [{ data: profile }, { data: membership }] = await Promise.all([
      db.from('profiles').select('role,account_status').eq('id', user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
    ]);
    const profileRole = String(profile?.role || 'guest');
    const userRole = profileRole === 'admin' ? 'admin' :
      (profileRole === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
    setRole(userRole);
    if (userRole !== 'partner' && userRole !== 'admin') {
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await db
      .from('bookings')
      .select(PARTNER_BOOKING_SELECT)
      .order('created_at', { ascending: false });

    if (queryError) {
      setError('We could not load booking requests. Refresh and try again.');
    } else {
      setBookings((data || []) as unknown as PartnerBooking[]);
      setError('');
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const replies = useBookingReplies(db, load);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <header className="bk-head">
          <div>
            <p className="eyebrow">{needsCount > 0 ? `${needsCount} waiting for your reply` : 'Booking requests'}</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Every request, in one place.
            </h1>
          </div>
          <div className="bk-head-actions">
            <Button variant="ghost" href="/partners/availability">Open calendar</Button>
            <Button href="/partners/marketing">Share your stay</Button>
          </div>
        </header>

        {(error || (replies.error && !replies.target)) && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error || replies.error}
          </p>
        )}
        {replies.notice && (
          <p role="status" className="hm-notice hm-notice-ok mt-5">
            {replies.notice}
          </p>
        )}

        {role === 'partner' && <RayPropBookingQueue />}

        <div className="bk-grid">
        <div className="bk-main">
        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading booking requests…</p>
        ) : bookings.length > 0 ? (
          <div className="bk-list">
            <div className="bk-tabs" role="tablist" aria-label="Filter booking requests">
              {(['all', 'needs', 'upcoming', 'past'] as const).map(id => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === id}
                  className={`bk-tab${activeFilter === id ? ' is-active' : ''}`}
                  onClick={() => setFilter(id)}
                >
                  {TAB_LABEL[id]} <span className="bk-tab-n">{counts[id]}</span>
                </button>
              ))}
            </div>
            {visibleBookings.length === 0 && (
              <Card className="bk-empty-card">
                <h2>{EMPTY_COPY[activeFilter].title}</h2>
                <p>{EMPTY_COPY[activeFilter].text}</p>
                <Button href="/partners/marketing">Open Share &amp; Studio</Button>
              </Card>
            )}
            <div className="rq-list">
              {visibleBookings.map(b => (
                <PartnerRequestCard key={b.id} booking={b} replies={replies} nowMs={nowMs} focused={focusedBooking?.id === b.id}>
                  {b.status === 'confirmed' && b.check_in <= today && (
                    <div className="rq-actions">
                      <Button
                        variant="ghost"
                        onClick={() => replies.ask(b, 'completed')}
                        disabled={replies.busyId === b.id || b.check_out > today}
                        title={b.check_out > today ? 'Available after check-out' : undefined}
                      >
                        Mark stay completed
                      </Button>
                      <Button variant="ghost" disabled={replies.busyId === b.id} onClick={() => replies.ask(b, 'no_show')}>
                        Record no-show
                      </Button>
                    </div>
                  )}
                </PartnerRequestCard>
              ))}
            </div>
          </div>
        ) : (
          <Card className="bk-empty-card">
            <h2>No booking requests yet</h2>
            <p>When a guest asks to book one of your stays it lands here. Sharing your listings is the fastest way to get the first one.</p>
            <Button href="/partners/marketing">Open Share &amp; Studio</Button>
          </Card>
        )}
        </div>

        <aside className="bk-flow" aria-label="What happens next">
          <h2>What happens next</h2>
          <ol>
            <li><span className="bk-flow-num">1</span><div><strong>A guest sends a request</strong><span>You get an email the moment someone asks about one of your stays.</span></div></li>
            <li><span className="bk-flow-num">2</span><div><strong>You reply from the desk</strong><span>Accept to hold the dates for 2 hours, or decline with a short reason.</span></div></li>
            <li><span className="bk-flow-num">3</span><div><strong>HAMLET confirms the booking</strong><span>Guest payment is verified by HAMLET, and your payout is queued after check-in.</span></div></li>
          </ol>
          <p className="bk-flow-foot">Hear about new requests straight away. <a href="/partners/profile">Turn on alerts</a></p>
        </aside>
        </div>

        <BookingReplyDrawer replies={replies} />
      </main>

      <SiteFooter />
    </div>
  );
}
