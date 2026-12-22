'use client';

import Link from 'next/link';
import { statusEntry } from '@/lib/statusLabels';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, ChevronRight, Inbox, PencilLine, Plus, Share2, type LucideIcon } from 'lucide-react';
import {
  getBrowserSupabase,
  isMissingSchemaObjectError,
  PARTNER_PROPERTY_SELECT,
} from '@/lib/next-supabase';
import { guestFacingNightlyNgn } from '@/lib/pricing';
import { comingUp, formatStayDates, lagosDate, nightsBetween, PARTNER_BOOKING_SELECT, partnerBookingGroup, sortNeedsReply, type PartnerBooking } from '@/lib/partnerRequests';
import { Card } from '@/components/ui';
import { BookingReplyDrawer } from '@/components/partners/BookingReplyDrawer';
import { PartnerListingRow } from '@/components/partners/PartnerListingRow';
import { PartnerRequestCard } from '@/components/partners/PartnerRequestCard';
import { useBookingReplies } from '@/components/partners/useBookingReplies';
import { OverviewExtras } from '@/components/partners/OverviewExtras';
import '@/components/partners/overview.css';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { PartnerNav } from './partner-nav';

type PartnerProperty = {
  id: string;
  title: string;
  area: string;
  property_type: string | null;
  bedrooms: number | null;
  capacity: number | null;
  nightly_rate: number;
  status: string;
  trust_label: string;
  review_note: string | null;
  updated_at: string;
  image_urls?: string[] | null;
  allow_partner_sharing?: boolean;
};

const STATUS_BADGE: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  pending_review: 'Under review',
  needs_correction: 'Needs a fix',
  approved: 'Live',
  paused: 'Paused',
  suspended: 'Suspended by HAMLET',
  rejected: 'Not approved',
};

type ListingFilter = 'all' | 'live' | 'finish' | 'other';
const FILTERS: Array<{ id: ListingFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'finish', label: 'To finish' },
  { id: 'other', label: 'Not showing' },
];
const listingGroup = (status: string): ListingFilter =>
  status === 'approved' ? 'live' : ['needs_correction', 'draft'].includes(status) ? 'finish' : 'other';
/** Enough rows to act on without a long scroll; the rest are one tap away. */
const FIRST_LISTINGS = 6;
const FIRST_REQUESTS = 3;

export default function PartnerDashboardPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [canUploadProperties, setCanUploadProperties] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [properties, setProperties] = useState<PartnerProperty[]>([]);
  const [shareFlagsDeployed, setShareFlagsDeployed] = useState(false);
  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [bookingsFailed, setBookingsFailed] = useState(false);
  const [providerChecks, setProviderChecks] = useState(0);
  const [filter, setFilter] = useState<ListingFilter>('all');
  const [showAll, setShowAll] = useState(false);
  // Ticks so a request for more time leaves the list once its deadline passes.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  // null until known (or when the check is not deployed): the prompt only shows on a definite "not yet".
  const [payoutVerified, setPayoutVerified] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [listingError, setListingError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Partner workspace is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners');
      return;
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      db
        .from('profiles')
        .select('role,full_name,partner_role,account_status')
        .eq('id', user.id)
        .maybeSingle(),
      db
        .from('partner_network_memberships')
        .select('primary_role,status')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    const profileRole = String(profile?.role || 'guest');
    const isActiveMember = membership?.status === 'active' && profile?.account_status !== 'suspended';
    const userRole =
      profileRole === 'admin'
        ? 'admin'
        : profile?.account_status !== 'suspended' &&
          (profileRole === 'partner' || isActiveMember)
          ? 'partner'
          : 'guest';
    setCanUploadProperties(userRole === 'admin' || isActiveMember);
    setRole(userRole);
    setPartnerName(String(profile?.full_name || ''));

    if (!['partner', 'admin'].includes(userRole)) {
      setLoading(false);
      return;
    }

    const [propResult, shareFlagResult, bookingResult, verifiedResult, providerResult] = await Promise.all([
      db
        .from('properties')
        .select(PARTNER_PROPERTY_SELECT)
        .order('updated_at', { ascending: false }),
      db.from('properties').select('id,allow_partner_sharing'),
      db
        .from('bookings')
        .select(PARTNER_BOOKING_SELECT)
        .in('status', ['requested', 'checking', 'awaiting_payment', 'confirmed'])
        .order('created_at', { ascending: false }),
      userRole === 'partner'
        ? db.rpc('is_partner_payout_verified', { target_user_id: user.id })
        : Promise.resolve({ data: true, error: null }),
      userRole === 'partner'
        ? db.rpc('partner_list_rayprop_booking_requests')
        : Promise.resolve({ data: [], error: null }),
    ]);
    setProviderChecks(
      Array.isArray(providerResult.data)
        ? (providerResult.data as Array<{ availability_status?: string }>).filter(r => r.availability_status === 'needs_confirmation').length
        : 0,
    );
    setPayoutVerified(verifiedResult.error || typeof verifiedResult.data !== 'boolean' ? null : verifiedResult.data);

    const flagMap = new Map<string, boolean>();
    if (!shareFlagResult.error && Array.isArray(shareFlagResult.data)) {
      setShareFlagsDeployed(true);
      for (const row of shareFlagResult.data as Array<{
        id: string;
        allow_partner_sharing?: boolean;
      }>) {
        flagMap.set(row.id, row.allow_partner_sharing !== false);
      }
    } else if (!isMissingSchemaObjectError(shareFlagResult.error)) {
      setShareFlagsDeployed(false);
    }

    if (propResult.error) {
      setError('We could not load your properties. Refresh and try again.');
    } else {
      const merged = ((propResult.data || []) as unknown as PartnerProperty[]).map(
        row => ({
          ...row,
          allow_partner_sharing: flagMap.has(row.id)
            ? flagMap.get(row.id)
            : true,
        }),
      );
      setProperties(merged);
      setError('');
    }
    setBookingsFailed(Boolean(bookingResult.error));
    if (!bookingResult.error) setBookings((bookingResult.data || []) as unknown as PartnerBooking[]);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function togglePause(property: PartnerProperty) {
    if (!db) return;
    setBusyId(property.id);
    setListingError('');
    setNotice('');
    try {
      if (property.status === 'approved') {
        const { error: rpcError } = await db.rpc('set_property_publication_pause', {
          target_property_id: property.id,
          paused: true,
          pause_note: 'Paused from partner dashboard.',
        });
        if (rpcError) throw new Error(rpcError.message);
        setNotice(`"${property.title}" is now paused and hidden from new search results.`);
      } else if (property.status === 'paused') {
        const { error: rpcError } = await db.rpc('set_property_publication_pause', {
          target_property_id: property.id,
          paused: false,
          pause_note: 'Resumed from partner dashboard.',
        });
        if (rpcError) throw new Error(rpcError.message);
        setNotice(`"${property.title}" is live on the marketplace again.`);
      }
      await load();
    } catch (caught) {
      setListingError(
        caught instanceof Error ? caught.message : 'Could not update listing status.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function toggleNetworkSharing(property: PartnerProperty) {
    if (!db) return;
    const nextValue = property.allow_partner_sharing === false;
    setBusyId(property.id);
    setListingError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc('set_property_sharing_permission', {
        target_property_id: property.id,
        allow_sharing: nextValue,
      });
      if (rpcError) throw new Error(rpcError.message);
      setNotice(
        nextValue
          ? `"${property.title}" is now open to HAMLET partner network sharing.`
          : `"${property.title}" is restricted to direct owner and manager sharing only.`,
      );
      await load();
    } catch (caught) {
      setListingError(
        caught instanceof Error
          ? caught.message
          : 'Could not update partner sharing permission.',
      );
    } finally {
      setBusyId('');
    }
  }

  const replies = useBookingReplies(db, load);
  const today = lagosDate(nowMs);
  const waiting = sortNeedsReply(bookings.filter(b => partnerBookingGroup(b, nowMs, today) === 'needs'), nowMs);
  const upcoming = comingUp(bookings, nowMs, today).slice(0, 3);

  // After the guests waiting for a reply: everything else that needs the partner, most valuable first.
  const attention = useMemo(() => {
    const items: Array<{ id: string; icon: LucideIcon; title: string; body: string; href: string; action: string }> = [];
    if (providerChecks > 0) {
      items.push({
        id: 'provider',
        icon: Inbox,
        title: `${providerChecks} availability ${providerChecks === 1 ? 'check' : 'checks'} to answer`,
        body: 'Say whether the home is free for the dates asked.',
        href: '/partners/bookings',
        action: 'Answer',
      });
    }
    for (const p of properties.filter(item => item.status === 'needs_correction')) {
      items.push({
        id: `fix-${p.id}`,
        icon: PencilLine,
        title: p.title,
        body: p.review_note || 'Open the listing to see what to change.',
        href: `/partners/properties/${encodeURIComponent(p.id)}/edit`,
        action: 'Fix and resubmit',
      });
    }
    if (role === 'partner' && payoutVerified === false) {
      items.push({
        id: 'verify',
        icon: BadgeCheck,
        title: 'Verify your identity to get paid',
        body: 'You keep earning. Payouts are released once you are verified.',
        href: '/partners/apply',
        action: 'Start verification',
      });
    }
    return items;
  }, [providerChecks, properties, role, payoutVerified]);

  const counts = {
    all: properties.length,
    live: properties.filter(p => listingGroup(p.status) === 'live').length,
    finish: properties.filter(p => listingGroup(p.status) === 'finish').length,
    other: properties.filter(p => listingGroup(p.status) === 'other').length,
  };
  // Acting on a listing can empty the chosen group; fall back to every listing.
  const activeFilter = counts[filter] > 0 ? filter : 'all';
  const matching = activeFilter === 'all' ? properties : properties.filter(p => listingGroup(p.status) === activeFilter);
  const shownListings = showAll ? matching : matching.slice(0, FIRST_LISTINGS);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const heroDate = new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace hm-partner-workspace">
        <div className="pd-hero">
          <div className="pd-hero-copy">
            <p className="eyebrow">{/* Dated once loaded: the page is built ahead, on another day. */}{loading ? 'Partner Desk' : heroDate}</p>
            <h1 className="serif hm-partner-page-title">
              {partnerName ? (
                <>
                  {greeting}, <em>{partnerName.split(' ')[0]}</em>.
                </>
              ) : (
                'Manage stays & bookings'
              )}
            </h1>
          </div>
          {canUploadProperties && (
            <div className="pd-hero-actions">
              {properties.some(p => p.status === 'approved') && (
                <Link href="/partners/marketing" className="hm-btn hm-btn-ghost">
                  <Share2 size={16} aria-hidden="true" />
                  <span>Share a stay</span>
                </Link>
              )}
              <Link href="/partners/properties/new" className={`hm-btn ${waiting.length > 0 ? 'hm-btn-ghost' : 'hm-btn-lime'} hm-partner-add`}>
                <Plus size={16} strokeWidth={2.75} aria-hidden="true" />
                <span>Add a listing</span>
              </Link>
            </div>
          )}
          {(['partner', 'admin'].includes(role)) && (
            <PartnerNav current="overview" hideNewListingAction applicant={role === "partner_applicant"} />
          )}
        </div>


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

        {loading ? (
          <p role="status" className="mt-8 text-sm text-ink-600">
            Loading partner workspace…
          </p>
        ) : !['partner', 'partner_applicant', 'admin'].includes(role) ? (
          <section className="mt-8 max-w-2xl rounded-3xl border border-ink-200 bg-white p-7">
            <h2 className="serif m-0 text-2xl font-medium text-ink-900">
              Partner workspace access
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              Join the HAMLET partner network to open your workspace immediately. Every active partner role can submit property listings; each listing is reviewed separately before publication.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/partners/apply" className="primary-button">
                Join partner network
              </Link>
              <Link href="/account" className="secondary-button">
                Back to guest account
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Who is waiting, then what is unfinished. */}
            <section className="po-section" aria-labelledby="po-attention-title">
              <div className="po-head-row">
                <h2 id="po-attention-title" className="po-h">
                  {waiting.length > 0
                    ? `${waiting.length} ${waiting.length === 1 ? 'guest is' : 'guests are'} waiting for you`
                    : attention.length > 0
                      ? 'Needs your attention'
                      : 'Nothing needs you right now'}
                </h2>
                {waiting.length > FIRST_REQUESTS && <Link href="/partners/bookings" className="hm-link">See all {waiting.length}</Link>}
              </div>
              {bookingsFailed && (
                <p role="alert" className="po-sub">
                  We could not load your requests. <Link href="/partners/bookings">Open booking requests</Link>
                </p>
              )}
              {waiting.length > 0 && (
                <div className="rq-list">
                  {waiting.slice(0, FIRST_REQUESTS).map(b => (
                    <PartnerRequestCard key={b.id} as="h3" booking={b} replies={replies} nowMs={nowMs} />
                  ))}
                </div>
              )}
              {attention.length > 0 && (
                <ul className="po-todo">
                  {attention.map(item => (
                    <li key={item.id}>
                      <Link href={item.href}>
                        <item.icon size={20} aria-hidden="true" />
                        <span><b>{item.title}</b><small>{item.body}</small></span>
                        <i>{item.action}</i>
                        <ChevronRight size={18} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="po-columns">
              <section className="po-section" aria-labelledby="po-listings-title">
                <div className="po-head-row">
                  <h2 id="po-listings-title" className="po-h">Your listings</h2>
                </div>

                {listingError && <p role="alert" className="hm-notice hm-notice-bad">{listingError}</p>}
                {notice && <p role="status" className="hm-notice hm-notice-ok">{notice}</p>}

                {properties.length > 0 ? (
                  <>
                    {counts.live < counts.all && (
                      <div className="po-filters" role="group" aria-label="Show listings">
                        {FILTERS.filter(f => counts[f.id] > 0).map(f => (
                          <button key={f.id} type="button" aria-pressed={activeFilter === f.id} onClick={() => { setFilter(f.id); setShowAll(false); }}>
                            {f.label} <span>{counts[f.id]}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <ul className="lr-list">
                      {shownListings.map(p => (
                        <PartnerListingRow
                          key={p.id}
                          listing={p}
                          statusLabel={STATUS_BADGE[p.status] || statusEntry(p.status).label}
                          busy={busyId === p.id}
                          canSetSharing={shareFlagsDeployed}
                          onTogglePause={() => void togglePause(p)}
                          onToggleSharing={() => void toggleNetworkSharing(p)}
                          share={{
                            id: p.id,
                            title: p.title,
                            area: p.area,
                            propertyType: p.property_type,
                            bedrooms: p.bedrooms,
                            capacity: p.capacity,
                            guestNightlyNgn: guestFacingNightlyNgn(Number(p.nightly_rate)),
                          }}
                        />
                      ))}
                    </ul>
                    {matching.length > FIRST_LISTINGS && (
                      <button type="button" className="po-more" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>
                        {showAll ? 'Show fewer' : `Show all ${matching.length}`}
                      </button>
                    )}
                  </>
                ) : (
                  <Card as="section" className="hm-card-dashed">
                    <h3 className="po-h" style={{ fontSize: 22 }}>Start here</h3>
                    <p className="po-sub" style={{ marginBottom: 14 }}>
                      Three steps to your first referral or booking.
                    </p>
                    <ol className="po-steps">
                      <li className="po-step po-step-done">
                        <span className="po-step-mark" aria-hidden="true">✓</span>
                        <div>
                          <b>You&apos;re in the partner network</b>
                          <p>Your workspace is open and you can share approved stays today.</p>
                        </div>
                      </li>
                      <li className="po-step">
                        <span className="po-step-mark" aria-hidden="true">2</span>
                        <div>
                          <b>Share a stay</b>
                          <p>Pick an approved stay, then send the flyer on WhatsApp. Visits and bookings are tracked to you.</p>
                        </div>
                        <Link href="/partners/marketing" className="hm-btn hm-btn-dark hm-btn-sm">
                          Open Share &amp; Studio
                        </Link>
                      </li>
                      <li className="po-step">
                        <span className="po-step-mark" aria-hidden="true">3</span>
                        <div>
                          <b>Or add a property you own or manage</b>
                          <p>Each listing is reviewed before it goes live.</p>
                        </div>
                        <Link href="/partners/properties/new" className="hm-btn hm-btn-ghost hm-btn-sm">
                          <Plus size={16} aria-hidden="true" />
                          Add a new listing
                        </Link>
                      </li>
                    </ol>
                  </Card>
                )}
              </section>

              <aside className="po-rail">
                {(upcoming.length > 0 || properties.length > 0) && (
                  <section className="po-section" aria-labelledby="po-upcoming-title">
                    <div className="po-head-row">
                      <h2 id="po-upcoming-title" className="po-h">Coming up</h2>
                      <Link href="/partners/availability" className="hm-link">Calendar</Link>
                    </div>
                    {upcoming.length > 0 ? (
                      <ul className="po-upcoming">
                        {upcoming.map(b => {
                          const nights = nightsBetween(b.check_in, b.check_out);
                          const start = new Date(`${b.check_in}T00:00:00Z`);
                          return (
                            <li key={b.id}>
                              <Link href={`/partners/bookings?booking=${encodeURIComponent(b.reference)}`}>
                                <time dateTime={b.check_in} aria-label={formatStayDates(b.check_in, b.check_out)}>
                                  <b>{start.getUTCDate()}</b>
                                  {start.toLocaleDateString('en-NG', { month: 'short', timeZone: 'UTC' })}
                                </time>
                                <span>
                                  <b>{b.profiles?.full_name || 'Verified guest'}</b>
                                  <small>{b.properties?.title || 'Your listing'}</small>
                                  <small>
                                    {nights} {nights === 1 ? 'night' : 'nights'} · {b.guest_count} {b.guest_count === 1 ? 'guest' : 'guests'}
                                    {b.status === 'awaiting_payment' ? ' · waiting for payment' : b.check_in <= today ? ' · staying now' : ''}
                                  </small>
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="po-sub">Confirmed stays appear here.</p>
                    )}
                  </section>
                )}
                {properties.length > 0 && role === 'partner' && <OverviewExtras />}
              </aside>
            </div>
            <BookingReplyDrawer replies={replies} />
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
