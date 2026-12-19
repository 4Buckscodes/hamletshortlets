'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Info, Share2 } from 'lucide-react';
import { Button, Card, DataTable, StatGrid, StatTile } from '@/components/ui';
import '@/components/partners/performance.css';
import { getBrowserSupabase, isMissingSchemaObjectError } from '@/lib/next-supabase';
import { formatNaira } from '@/lib/pricing';
import type { PartnerMarketingPerformance } from '@/lib/share-engine';
import { PartnerShareActions } from '@/components/share/PartnerShareActions';
import { ActivityChart, ShareDonut, deltaLabel, type DayPoint } from '@/components/partners/PerformanceCharts';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { PartnerNav } from '../partner-nav';

type WindowOption = {
  id: '7d' | '30d' | '90d' | 'all';
  label: string;
  days: number | null;
};

const WINDOWS: WindowOption[] = [
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
  { id: 'all', label: 'All time', days: null },
];

const EMPTY_PERFORMANCE: PartnerMarketingPerformance = {
  window_days: null,
  events: {
    share_initiated: 0,
    whatsapp_handoff: 0,
    link_copied: 0,
    card_generated: 0,
    qr_generated: 0,
    link_visited: 0,
    unique_visitors: 0,
    enquiries_generated: 0,
  },
  financials: {
    booking_requests: 0,
    open_booking_requests: 0,
    confirmed_bookings: 0,
    completed_bookings: 0,
    potential_opportunity_ngn: 0,
    earnings_pending_ngn: 0,
    earnings_eligible_ngn: 0,
    earnings_paid_ngn: 0,
    earnings_reversed_ngn: 0,
  },
  properties: [],
};

export default function PartnerMarketingAnalyticsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [selectedWindow, setSelectedWindow] = useState<WindowOption>(WINDOWS[1]);
  const [data, setData] = useState<PartnerMarketingPerformance>(EMPTY_PERFORMANCE);
  // The same numbers for the period just before this one (null for All time, or if it could not be read).
  const [previous, setPrevious] = useState<{ visits: number; shares: number; requests: number; confirmed: number } | null>(null);
  const [series, setSeries] = useState<DayPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // null until known (or when the check is not deployed): the notice only shows on a definite "not yet".
  const [payoutVerified, setPayoutVerified] = useState<boolean | null>(null);

  const load = useCallback(
    async (windowOpt: WindowOption) => {
      if (!db) {
        setError('Partner workspace is not configured on this deployment.');
        setLoading(false);
        return;
      }

      setLoading(true);
      const { data: sessionRes } = await db.auth.getSession();
      const user = sessionRes.session?.user;
      if (!user) {
        window.location.assign('/signin?next=/partners/analytics');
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

      const days = windowOpt.days;
      const [{ data: perfData, error: rpcError }, verifiedResult, doubled, daily] = await Promise.all([
        db.rpc('get_my_marketing_performance', { window_days: days }),
        userRole === 'partner'
          ? db.rpc('is_partner_payout_verified', { target_user_id: user.id })
          : Promise.resolve({ data: true, error: null }),
        days ? db.rpc('get_my_marketing_performance', { window_days: days * 2 }) : Promise.resolve({ data: null, error: null }),
        db.rpc('get_my_share_activity_daily', { window_days: days ?? 90 }),
      ]);
      if (!daily.error && Array.isArray(daily.data)) {
        setSeries(
          (daily.data as Array<{ day: string; shares: number | string; visits: number | string }>).map(row => ({
            day: String(row.day).slice(0, 10),
            shares: Number(row.shares) || 0,
            visits: Number(row.visits) || 0,
          })),
        );
      } else {
        setSeries([]);
      }
      const shareCount = (e: PartnerMarketingPerformance['events']) => e.whatsapp_handoff + e.link_copied + e.card_generated + e.qr_generated;
      if (!rpcError && perfData && !doubled.error && doubled.data) {
        const cur = perfData as PartnerMarketingPerformance;
        const both = doubled.data as PartnerMarketingPerformance;
        const curEvents = { ...EMPTY_PERFORMANCE.events, ...(cur.events || {}) };
        const bothEvents = { ...EMPTY_PERFORMANCE.events, ...(both.events || {}) };
        setPrevious({
          visits: Math.max(0, bothEvents.link_visited - curEvents.link_visited),
          shares: Math.max(0, shareCount(bothEvents) - shareCount(curEvents)),
          requests: Math.max(0, (both.financials?.booking_requests ?? 0) - (cur.financials?.booking_requests ?? 0)),
          confirmed: Math.max(0, (both.financials?.confirmed_bookings ?? 0) - (cur.financials?.confirmed_bookings ?? 0)),
        });
      } else {
        setPrevious(null);
      }
      setPayoutVerified(verifiedResult.error || typeof verifiedResult.data !== 'boolean' ? null : verifiedResult.data);

      if (!rpcError && perfData) {
        const parsed = perfData as PartnerMarketingPerformance;
        setData({
          window_days: parsed.window_days ?? windowOpt.days,
          events: {
            ...EMPTY_PERFORMANCE.events,
            ...(parsed.events || {}),
          },
          financials: {
            ...EMPTY_PERFORMANCE.financials,
            ...(parsed.financials || {}),
          },
          properties: Array.isArray(parsed.properties) ? parsed.properties : [],
        });
        setError('');
      } else if (isMissingSchemaObjectError(rpcError)) {
        setData(EMPTY_PERFORMANCE);
        setError('');
      } else if (rpcError) {
        setError(rpcError.message || 'Could not load marketing performance.');
      }

      setLoading(false);
    },
    [db],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(selectedWindow);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, selectedWindow]);

  const ev = data.events;
  const fin = data.financials;
  const share = ev.share_initiated;
  const funnel = [
    { id: 'shares', label: 'Shares started', note: `${ev.card_generated} flyers · ${ev.qr_generated} QR codes · ${ev.whatsapp_handoff} WhatsApp opens · ${ev.link_copied} links copied`, value: share, rate: '' },
    { id: 'visitors', label: 'People who opened your links', note: `${ev.link_visited} visits in total`, value: ev.unique_visitors, rate: share > 0 ? `${(ev.unique_visitors / share).toFixed(1)} per share` : '' },
    { id: 'requests', label: 'Booking requests', note: `${ev.enquiries_generated} guest enquiries as well`, value: fin.booking_requests, rate: ev.unique_visitors > 0 ? `${Math.min(100, (fin.booking_requests / ev.unique_visitors) * 100).toFixed(1)}% of visitors` : '' },
    { id: 'confirmed', label: 'Confirmed bookings', note: `${fin.open_booking_requests} still waiting for a reply`, value: fin.confirmed_bookings, rate: fin.booking_requests > 0 ? `${Math.min(100, (fin.confirmed_bookings / fin.booking_requests) * 100).toFixed(0)}% of requests` : '' },
    { id: 'completed', label: 'Completed stays', note: 'Guests who have stayed and checked out', value: fin.completed_bookings, rate: fin.confirmed_bookings > 0 ? `${Math.min(100, (fin.completed_bookings / fin.confirmed_bookings) * 100).toFixed(0)}% of confirmed` : '' },
  ];
  const funnelMax = Math.max(1, ...funnel.map(step => step.value));
  const conversionPct =
    ev.unique_visitors > 0
      ? Math.min(100, (fin.confirmed_bookings / ev.unique_visitors) * 100)
      : 0;

  const shareTotal = ev.whatsapp_handoff + ev.link_copied + ev.card_generated + ev.qr_generated;
  const kpis: Array<{ key: 'visits' | 'shares' | 'requests' | 'confirmed'; label: string; value: number; note: string }> = [
    { key: 'visits', label: 'Link visits', value: ev.link_visited, note: `${ev.unique_visitors} ${ev.unique_visitors === 1 ? 'person' : 'people'}` },
    { key: 'shares', label: 'Shares and copies', value: shareTotal, note: 'WhatsApp, links, flyers, QR' },
    { key: 'requests', label: 'Booking requests', value: fin.booking_requests, note: fin.open_booking_requests > 0 ? `${fin.open_booking_requests} waiting for a reply` : 'Nothing waiting' },
    { key: 'confirmed', label: 'Confirmed bookings', value: fin.confirmed_bookings, note: `${fin.completed_bookings} stays completed` },
  ];
  const topProperty = [...data.properties].sort((a, b) => b.visits - a.visits)[0];
  const insights: string[] = [];
  if (shareTotal === 0) {
    insights.push('You have not shared a stay in this period. Open Share & Studio, pick a tone and send your first tracked link.');
  } else if (ev.link_visited === 0) {
    insights.push(`You shared ${shareTotal} ${shareTotal === 1 ? 'time' : 'times'}, but nobody has opened a link yet. Try sharing where your guests already are, such as a WhatsApp status or a group.`);
  } else {
    insights.push(`${ev.unique_visitors} ${ev.unique_visitors === 1 ? 'person' : 'people'} opened your links across ${shareTotal} ${shareTotal === 1 ? 'share' : 'shares'}, about ${(ev.link_visited / shareTotal).toFixed(1)} visits for each.`);
  }
  if (ev.unique_visitors > 0 && fin.booking_requests === 0) {
    insights.push('Visitors are arriving but not requesting dates yet. A clear nightly rate and a short, warm message tend to help.');
  }
  if (fin.open_booking_requests > 0) {
    insights.push(`${fin.open_booking_requests} booking ${fin.open_booking_requests === 1 ? 'request is' : 'requests are'} waiting for a reply. Quick answers keep guests booking.`);
  }
  if (topProperty && topProperty.visits > 0 && data.properties.length > 1) {
    insights.push(`${topProperty.title} is drawing the most visits (${topProperty.visits}).`);
  }
  if (fin.confirmed_bookings > 0 && ev.unique_visitors > 0) {
    insights.push(`${conversionPct.toFixed(1)}% of visitors ended in a confirmed booking.`);
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Performance</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl hm-partner-page-title">
              What&rsquo;s working, <em>at a glance.</em>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600 pd-hero-sub">
              How guests find your shares, where they come from, and what turns into bookings and commission, matched to the HAMLET ledger.
            </p>
          </div>
          {(role === 'partner' || role === 'admin') && (
            <PartnerNav current="analytics" />
          )}
        </div>

        {error && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error}
          </p>
        )}

        {role !== 'partner' && role !== 'admin' && !loading ? (
          <section className="mt-8 max-w-2xl rounded-3xl border border-ink-200 bg-white p-7">
            <h2 className="serif m-0 text-2xl font-medium text-ink-900">
              Partner workspace access
            </h2>
            <div className="mt-4">
              <Link href="/partners/apply" className="primary-button">
                Join partner network
              </Link>
            </div>
          </section>
        ) : (
          <>
            <div className="pf-controls">
              <div className="pc-periods" role="group" aria-label="Analytics time window">
                {WINDOWS.map(w => (
                  <button key={w.id} type="button" aria-pressed={selectedWindow.id === w.id} onClick={() => setSelectedWindow(w)}>
                    {w.id === 'all' ? 'All' : w.id.toUpperCase()}
                  </button>
                ))}
              </div>
              <Button href="/partners/marketing" variant="ghost" size="sm">
                <Share2 size={16} aria-hidden="true" />
                Share a stay
              </Button>
            </div>

            <div className="pc-kpis">
              {kpis.map(kpi => {
                const delta = deltaLabel(kpi.value, previous ? previous[kpi.key] : null);
                return (
                  <div key={kpi.key} className="pc-kpi">
                    <p>{kpi.label}</p>
                    <strong>{kpi.value.toLocaleString('en-NG')}</strong>
                    <small>
                      {delta ? (
                        <>
                          <span className={`pc-delta-${delta.tone === 'flat' ? 'up' : delta.tone}`}>{delta.text}</span> vs previous {selectedWindow.days} days
                        </>
                      ) : (
                        kpi.note
                      )}
                    </small>
                  </div>
                );
              })}
            </div>

            <div className="pc-grid2">
              <section className="pc-panel" aria-label="Activity over time">
                <h2>Activity over time</h2>
                <p className="pc-panel-sub">Daily link visits and shares, last {series.length || selectedWindow.days || 90} days</p>
                {series.length > 0 && series.some(p => p.visits > 0 || p.shares > 0) ? (
                  <ActivityChart points={series} />
                ) : (
                  <p className="pc-empty">Nothing to chart yet. Share a stay from Share &amp; Studio and your visits will appear here.</p>
                )}
              </section>
              <section className="pc-panel" aria-label="How you shared">
                <h2>How you shared</h2>
                <p className="pc-panel-sub">By type, {selectedWindow.label.toLowerCase()}</p>
                <ShareDonut
                  centre="shares"
                  slices={[
                    { label: 'WhatsApp opens', value: ev.whatsapp_handoff },
                    { label: 'Links copied', value: ev.link_copied },
                    { label: 'Flyers', value: ev.card_generated },
                    { label: 'QR codes', value: ev.qr_generated },
                  ]}
                />
              </section>
            </div>

            <section className="pc-panel" style={{ marginTop: 14 }} aria-label="What the numbers are telling you">
              <h2>What the numbers are telling you</h2>
              <p className="pc-panel-sub">Plain-language reads from {selectedWindow.label.toLowerCase()}</p>
              <ul className="pc-insights">
                {insights.map(line => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>

            {/* Money first: what has been earned, what is coming, what is on hold */}
            <section aria-label="Commission and settlement breakdown" className="pf-section">
              <div className="pf-head">
                <h2 className="pf-h">What you have earned</h2>
                <Link href="/partners/earnings" className="hm-link">
                  Open full payout ledger
                </Link>
              </div>
              {role === 'partner' && payoutVerified === false && fin.earnings_eligible_ngn > 0 ? (
                <p className="hm-notice hm-notice-warn" role="status">
                  <span>
                    <strong>Your eligible earnings are on hold.</strong> Payouts are released once HAMLET has verified your identity.{' '}
                    <Link href="/partners/apply" className="hm-link">Start verification</Link>
                  </span>
                </p>
              ) : null}
              <StatGrid>
                <StatTile
                  tone="band"
                  label="Eligible for payout"
                  value={fin.earnings_eligible_ngn}
                  prefix="₦"
                  hint="Completed stays approved in the ledger"
                />
                <StatTile
                  label="Pending completion"
                  value={fin.earnings_pending_ngn}
                  prefix="₦"
                  hint="Confirmed stays awaiting guest checkout"
                />
                <StatTile
                  label="Paid and settled"
                  value={fin.earnings_paid_ngn}
                  prefix="₦"
                  hint={fin.earnings_reversed_ngn > 0 ? `Reversed or refunded: ${formatNaira(fin.earnings_reversed_ngn)}` : 'Caution deposits are not part of commissions'}
                />
                <StatTile
                  label="Potential, not yet earned"
                  value={fin.potential_opportunity_ngn}
                  prefix="₦"
                  hint="Open booking requests that are not confirmed yet"
                />
              </StatGrid>
            </section>

            {/* From a share to a stay */}
            <section aria-label="Distribution funnel" className="pf-section">
              <div className="pf-head">
                <h2 className="pf-h">From a share to a stay</h2>
                <p className="pf-aside">
                  {ev.unique_visitors > 0
                    ? `${conversionPct.toFixed(1)}% of visitors end in a confirmed booking`
                    : 'Share a stay to start tracking'}
                </p>
              </div>
              <Card padded={false}>
                <ol className="pf-funnel">
                  {funnel.map(step => (
                    <li key={step.id} className="pf-step">
                      <div className="pf-step-label">
                        <b>{step.label}</b>
                        <small>{step.note}</small>
                      </div>
                      <div className="pf-bar" aria-hidden="true">
                        <span style={{ width: step.value > 0 ? `${Math.max(2, (step.value / funnelMax) * 100)}%` : '0%' }} />
                      </div>
                      <div className="pf-step-value">
                        <b>{step.value}</b>
                        <small>{step.rate || ' '}</small>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
              <p className="pf-note">
                <Info size={16} aria-hidden="true" />
                <span>
                  WhatsApp opens are recorded when you open WhatsApp from HAMLET; WhatsApp does not report whether a message was sent, so visits and bookings are the real measure.
                </span>
              </p>
            </section>

            {/* Property-by-Property Breakdown */}
            <section aria-label="Property performance breakdown" className="pf-section">
              <h2 className="pf-h">Performance by property</h2>

              {loading ? (
                <p role="status" className="pf-aside">
                  Refreshing property metrics…
                </p>
              ) : data.properties.length === 0 ? (
                <Card as="section" className="hm-card-dashed" style={{ textAlign: 'center' }}>
                  <p className="hm-empty-title" style={{ margin: 0 }}>No tracked shares or attributed bookings yet</p>
                  <p className="pf-aside" style={{ margin: '6px auto 16px', maxWidth: 460 }}>
                    Send an approved stay on WhatsApp or download a flyer from Share &amp; Studio, and visits and bookings will appear here.
                  </p>
                  <Button href="/partners/marketing" size="sm">Open Share &amp; Studio</Button>
                </Card>
              ) : (
                <>
                  {/* Phones and tablets: one card per property */}
                  <div className="pf-cards pf-cards-only">
                    {data.properties.map(row => (
                      <article key={row.property_id} className="pf-card">
                        <div className="pf-card-top">
                          <div>
                            <p className="pf-card-area">{row.area || 'Lagos'}</p>
                            <h3>{row.title}</h3>
                          </div>
                          <span className="hm-status hm-status-neutral">{row.shares} shares</span>
                        </div>
                        <dl>
                          <div>
                            <dt>Visits</dt>
                            <dd>{row.visits} ({row.unique_visitors} unique)</dd>
                          </div>
                          <div>
                            <dt>Requests</dt>
                            <dd>{row.booking_requests} ({row.enquiries} enquiries)</dd>
                          </div>
                          <div>
                            <dt>Confirmed</dt>
                            <dd className="pf-ok">{row.confirmed_bookings} ({row.completed_bookings} done)</dd>
                          </div>
                        </dl>
                        <div className="pf-card-foot">
                          <span>
                            Eligible and paid: <strong>{formatNaira(row.eligible_earnings_ngn + row.paid_earnings_ngn)}</strong>
                          </span>
                          <PartnerShareActions compact stay={{ id: row.property_id, title: row.title, area: row.area }} />
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* Desktop: one table */}
                  <Card padded={false} className="pf-table-only">
                    <DataTable caption="Performance by property">
                      <thead>
                        <tr>
                          <th>Property</th>
                          <th>Shares</th>
                          <th>Visits (unique)</th>
                          <th>Enquiries</th>
                          <th>Requests</th>
                          <th>Confirmed / done</th>
                          <th>Pending · eligible · paid</th>
                          <th>Quick share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.properties.map(row => (
                          <tr key={row.property_id}>
                            <td>
                              <Link href={`/stays/${encodeURIComponent(row.property_id)}`} className="hm-link">
                                {row.title}
                              </Link>
                              <div className="hm-meta">{row.area || 'Lagos'}</div>
                            </td>
                            <td className="hm-num">{row.shares}</td>
                            <td className="hm-num">{row.visits} <span className="hm-meta">({row.unique_visitors})</span></td>
                            <td className="hm-num">{row.enquiries}</td>
                            <td className="hm-num">{row.booking_requests}</td>
                            <td className="hm-num"><strong className="pf-ok">{row.confirmed_bookings}</strong> / {row.completed_bookings}</td>
                            <td className="hm-num">
                              {formatNaira(row.pending_earnings_ngn)} · <strong>{formatNaira(row.eligible_earnings_ngn)}</strong> · {formatNaira(row.paid_earnings_ngn)}
                            </td>
                            <td>
                              <PartnerShareActions compact stay={{ id: row.property_id, title: row.title, area: row.area }} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                  </Card>
                </>
              )}
            </section>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
