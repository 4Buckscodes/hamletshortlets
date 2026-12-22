'use client';

import Link from 'next/link';
import { statusEntry } from '@/lib/statusLabels';
import { StatusPill } from '@/components/ui/StatusPill';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  PauseCircle,
  PlayCircle,
  Plus,
  Share2,
} from 'lucide-react';
import {
  getBrowserSupabase,
  isMissingSchemaObjectError,
  PARTNER_PROPERTY_SELECT,
} from '@/lib/next-supabase';
import { PartnerShareActions } from '@/components/share/PartnerShareActions';
import { guestFacingNightlyNgn } from '@/lib/pricing';
import { Card, StatGrid, StatTile } from '@/components/ui';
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
  needs_correction: 'Correction requested',
  approved: 'Live on marketplace',
  paused: 'Paused by partner',
  suspended: 'Suspended by ops',
  rejected: 'Not approved',
};

export default function PartnerDashboardPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [canUploadProperties, setCanUploadProperties] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [properties, setProperties] = useState<PartnerProperty[]>([]);
  const [shareFlagsDeployed, setShareFlagsDeployed] = useState(false);
  const [pendingBookingCount, setPendingBookingCount] = useState(0);
  // null until known (or when the check is not deployed): the prompt only shows on a definite "not yet".
  const [payoutVerified, setPayoutVerified] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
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

    const [propResult, shareFlagResult, bookingResult, verifiedResult] = await Promise.all([
      db
        .from('properties')
        .select(PARTNER_PROPERTY_SELECT)
        .order('updated_at', { ascending: false }),
      db.from('properties').select('id,allow_partner_sharing'),
      db
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .in('status', ['requested', 'checking']),
      userRole === 'partner'
        ? db.rpc('is_partner_payout_verified', { target_user_id: user.id })
        : Promise.resolve({ data: true, error: null }),
    ]);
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
    setPendingBookingCount(bookingResult.count || 0);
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
    setError('');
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
      setError(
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
    setError('');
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
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not update partner sharing permission.',
      );
    } finally {
      setBusyId('');
    }
  }

  // What needs the partner today, most valuable first.
  const attention = useMemo(() => {
    const items: Array<{ id: string; tone: 'warn' | 'bad' | 'info'; title: string; body: string; href: string; action: string }> = [];
    if (pendingBookingCount > 0) {
      items.push({
        id: 'bookings',
        tone: 'warn',
        title: `${pendingBookingCount} booking ${pendingBookingCount === 1 ? 'request is' : 'requests are'} waiting for you`,
        body: 'Guests are waiting for dates to be confirmed. A quick answer keeps the booking.',
        href: '/partners/bookings',
        action: 'Review requests',
      });
    }
    for (const p of properties.filter(item => item.status === 'needs_correction')) {
      items.push({
        id: `fix-${p.id}`,
        tone: 'bad',
        title: `${p.title} needs a correction`,
        body: p.review_note ? `Reviewer note: ${p.review_note}` : 'Open the listing to see what to change, then resubmit it.',
        href: `/partners/properties/${encodeURIComponent(p.id)}/edit`,
        action: 'Fix and resubmit',
      });
    }
    if (role === 'partner' && payoutVerified === false) {
      items.push({
        id: 'verify',
        tone: 'info',
        title: 'Verify your identity to receive payouts',
        body: 'You can keep sharing and earning. Payouts stay on hold until HAMLET has verified you, then they are released.',
        href: '/partners/apply',
        action: 'Start verification',
      });
    }
    return items;
  }, [pendingBookingCount, properties, role, payoutVerified]);

  const liveCount = properties.filter(p => p.status === 'approved').length;
  const correctionCount = properties.filter(p => ['needs_correction', 'draft'].includes(p.status)).length;
  const spotlight = properties.find(p => p.status === 'approved') ?? properties[0] ?? null;
  const spotlightPhoto = spotlight?.image_urls?.[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const heroDate = new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const heroSummary =
    properties.length === 0
      ? 'Add your first listing to start sharing and earning. Here is how your desk is set up.'
      : pendingBookingCount > 0
        ? `${pendingBookingCount} booking ${pendingBookingCount === 1 ? 'request is' : 'requests are'} waiting for your reply. Here is what is moving across your desk today.`
        : `${liveCount} of your ${properties.length} ${properties.length === 1 ? 'listing is' : 'listings are'} live. Nothing needs your reply right now.`;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace hm-partner-workspace">
        <div className="pd-hero">
          <div className="pd-hero-copy">
            <p className="eyebrow">{heroDate} · Partner Desk</p>
            <h1 className="serif hm-partner-page-title">
              {partnerName ? (
                <>
                  {greeting}, <em>{partnerName.split(' ')[0]}</em>.
                </>
              ) : (
                'Manage stays & bookings'
              )}
            </h1>
            {!loading && ['partner', 'admin'].includes(role) && <p className="pd-hero-sub">{heroSummary}</p>}
          </div>
          {canUploadProperties && (
            <div className="pd-hero-actions">
              {properties.some(p => p.status === 'approved') && role !== 'partner_applicant' && (
                <Link href="/partners/marketing" className="hm-btn hm-btn-ghost">
                  <Share2 size={16} aria-hidden="true" />
                  <span>Share stay</span>
                </Link>
              )}
              <Link href="/partners/properties/new" className="hm-btn hm-btn-lime hm-partner-add">
                <Plus size={16} strokeWidth={2.75} aria-hidden="true" />
                <span>Add a listing</span>
              </Link>
            </div>
          )}
          {(['partner', 'admin'].includes(role)) && (
            <PartnerNav current="overview" hideNewListingAction applicant={role === "partner_applicant"} />
          )}
        </div>


        {error && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="hm-notice hm-notice-ok mt-5">
            {notice}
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
            {/* Summary Metrics */}
            <StatGrid className="mt-6 sm:mt-7">
              <StatTile label="Live on marketplace" value={liveCount} hint={properties.length > 0 ? `of ${properties.length} ${properties.length === 1 ? 'listing' : 'listings'}` : undefined} />
              <StatTile
                label="Awaiting your reply"
                value={pendingBookingCount}
                tone={pendingBookingCount > 0 ? 'attention' : 'default'}
                href="/partners/bookings"
                hint={pendingBookingCount === 0 ? 'Inbox zero' : 'Reply to keep guests booking'}
              />
              <StatTile label="Needs correction or draft" value={correctionCount} hint={correctionCount === 0 ? 'All clear' : 'Finish these to go live'} />
              <StatTile label="Your listings" value={properties.length} hint="In every status" />
            </StatGrid>

            {spotlight && (
              <section className="pd-spotlight-row" aria-label="Your stay">
                <article className="pd-spotlight" style={spotlightPhoto ? { backgroundImage: `url("${spotlightPhoto}")` } : undefined}>
                  <span className="pd-spotlight-chip">{STATUS_BADGE[spotlight.status] || statusEntry(spotlight.status).label}</span>
                  <div className="pd-spotlight-body">
                    <p className="pd-spotlight-kicker">{liveCount > 0 ? 'Your spotlight stay' : 'Your stay'}</p>
                    <h2>{spotlight.title}</h2>
                    <p className="pd-spotlight-facts">
                      {[`${spotlight.area} · Lagos`, spotlight.bedrooms ? `${spotlight.bedrooms} ${spotlight.bedrooms === 1 ? 'bedroom' : 'bedrooms'}` : null, spotlight.capacity ? `Sleeps ${spotlight.capacity}` : null].filter(Boolean).join('  ·  ')}
                    </p>
                    <div className="pd-spotlight-foot">
                      <p className="pd-spotlight-price">
                        ₦{Number(spotlight.nightly_rate || 0).toLocaleString('en-NG')}
                        <small> / night owner base rate</small>
                      </p>
                      <div className="pd-spotlight-actions">
                        {spotlight.status === 'approved' && role !== 'partner_applicant' && (
                          <Link href="/partners/marketing" className="hm-btn hm-btn-lime hm-btn-sm">
                            <Share2 size={15} aria-hidden="true" /> Share stay
                          </Link>
                        )}
                        <Link href={`/partners/properties/${encodeURIComponent(spotlight.id)}/edit`} className="hm-btn hm-btn-ghost hm-btn-sm">
                          Edit
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>

                {role !== 'partner_applicant' && (
                  <aside className="pd-paper">
                    <p className="pd-paper-kicker">Share &amp; Studio</p>
                    <h2>
                      Your stay, on <em>every status.</em>
                    </h2>
                    <p>One link, ready for WhatsApp, Instagram, X or a flyer by the door, with every visit tracked back to you.</p>
                    <div className="pd-paper-actions">
                      <Link href="/partners/marketing" className="pd-paper-primary">
                        <Share2 size={15} aria-hidden="true" /> Open Studio
                      </Link>
                      <Link href="/partners/analytics" className="pd-paper-secondary">
                        <BarChart3 size={15} aria-hidden="true" /> My performance
                      </Link>
                    </div>
                  </aside>
                )}
              </section>
            )}

            {spotlight && role === 'partner' && <OverviewExtras propertyId={spotlight.id} />}

            {/* What needs the partner today, most valuable first */}
            {attention.length > 0 && (
              <section className="po-section" aria-labelledby="po-attention-title">
                <h2 id="po-attention-title" className="po-h">Needs your attention</h2>
                <ul className="po-attn-list">
                  {attention.map(item => (
                    <li key={item.id} className={`po-attn po-attn-${item.tone}`}>
                      <div>
                        <b>{item.title}</b>
                        <p>{item.body}</p>
                      </div>
                      <Link href={item.href} className="hm-btn hm-btn-dark hm-btn-sm">
                        {item.action}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Properties Section */}
            <section className="po-section" aria-labelledby="po-listings-title">
              <div className="po-head-row">
                <h2 id="po-listings-title" className="po-h">Your properties ({properties.length})</h2>
                <Link href="/partners/properties/new" className="hm-link">
                  <Plus size={16} aria-hidden="true" />
                  Add another listing
                </Link>
              </div>

              {properties.length > 0 ? (
                <div className="po-grid">
                  {properties.map(p => {
                    const photo = p.image_urls?.[0];
                    const facts = [
                      p.bedrooms ? `${p.bedrooms} ${p.bedrooms === 1 ? 'bedroom' : 'bedrooms'}` : null,
                      p.capacity ? `up to ${p.capacity} guests` : null,
                    ].filter(Boolean);
                    return (
                      <article key={p.id} className="po-card">
                        {photo ? (
                          <div className="po-card-media" role="img" aria-label={`${p.title} photo`} style={{ backgroundImage: `url("${photo}")` }} />
                        ) : (
                          <div className="po-card-media po-card-media-empty">No photo yet</div>
                        )}
                        <div className="po-card-body">
                          <div className="po-card-top">
                            <div>
                              <p className="po-area">{p.area} · Lagos</p>
                              <h3 className="po-title">{p.title}</h3>
                            </div>
                            <StatusPill tone={statusEntry(p.status).tone}>{STATUS_BADGE[p.status] || statusEntry(p.status).label}</StatusPill>
                          </div>

                          <p className="po-facts">
                            {facts.length > 0 ? `${facts.join(' · ')} · ` : ''}
                            Owner base rate:{' '}
                            <strong>₦{Number(p.nightly_rate || 0).toLocaleString('en-NG')}/night</strong>
                          </p>

                          {p.review_note && (
                            <p className="po-note">
                              <AlertTriangle size={16} aria-hidden="true" />
                              <span>
                                <strong>Review note:</strong> {p.review_note}
                              </span>
                            </p>
                          )}

                          {p.status === 'approved' && (
                            <div className="po-distribution">
                              <div className="po-distribution-head">
                                <span>Instant distribution</span>
                                {shareFlagsDeployed && (
                                  <button
                                    type="button"
                                    disabled={busyId === p.id}
                                    onClick={() => void toggleNetworkSharing(p)}
                                    className="po-linkbtn"
                                  >
                                    {p.allow_partner_sharing === false
                                      ? 'Network sharing: Off (Enable)'
                                      : 'Network sharing: Open'}
                                  </button>
                                )}
                              </div>
                              <PartnerShareActions
                                stay={{
                                  id: p.id,
                                  title: p.title,
                                  area: p.area,
                                  propertyType: p.property_type,
                                  bedrooms: p.bedrooms,
                                  capacity: p.capacity,
                                  guestNightlyNgn: guestFacingNightlyNgn(Number(p.nightly_rate)),
                                }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="po-card-actions">
                          <Link
                            href={`/partners/properties/${encodeURIComponent(p.id)}/edit`}
                            className="hm-btn hm-btn-dark hm-btn-sm"
                          >
                            {['needs_correction', 'draft'].includes(p.status) ? 'Edit & resubmit' : 'Manage listing'}
                          </Link>
                          <Link
                            href={`/partners/availability?property=${encodeURIComponent(p.id)}`}
                            className="hm-btn hm-btn-ghost hm-btn-sm"
                          >
                            Calendar
                          </Link>
                          {(p.status === 'approved' || p.status === 'paused') && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void togglePause(p)}
                              className="hm-btn hm-btn-ghost hm-btn-sm"
                            >
                              {p.status === 'approved' ? (
                                <>
                                  <PauseCircle size={16} aria-hidden="true" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <PlayCircle size={16} aria-hidden="true" />
                                  Resume
                                </>
                              )}
                            </button>
                          )}
                          {p.status === 'approved' && (
                            <Link
                              href={`/stays/${encodeURIComponent(p.id)}`}
                              className="hm-btn hm-btn-ghost hm-btn-sm"
                            >
                              Public page
                            </Link>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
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
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
