/* ==========================================================================
   HAMLET · Partner Desk — Performance view
   ========================================================================== */
'use strict';

function perfKpiCard(opts, reveal) {
  return `<article class="kpi-card reveal reveal-${reveal}">
    <div class="kpi-top"><span class="kpi-label">${esc(opts.label)}</span><span class="kpi-ic">${icon(opts.icon, 15)}</span></div>
    <div class="kpi-val"><strong>${opts.value}</strong><span>${esc(opts.suffix)}</span></div>
    <div class="kpi-foot">
      <span>${esc(opts.footLeft)}</span>
      <span class="kpi-delta ${opts.flat ? 'is-flat' : ''}">${opts.flat ? icon('check', 13) : icon(opts.delta >= 0 ? 'arrowUpRight' : 'arrowDownRight', 13)} ${esc(opts.footRight)}</span>
    </div>
  </article>`;
}

function performanceView() {
  const period = ['7D', '30D', '90D'].includes(state.perfPeriod) ? state.perfPeriod : '30D';
  const meta = PERIOD_META[period];
  const live = liveListing();
  const values = viewsSeries(period);
  const dates = chartDates(period);
  const views = viewsTotal(period);
  const deltaViews = pctDelta(views, meta.prevViews);
  const saves = savesTotal(period);
  const deltaSaves = pctDelta(saves, meta.prevSaves);
  const shares = sharesTotal(period);
  const deltaShares = pctDelta(shares, meta.prevShares);
  const pending = pendingRequests();
  const traffic = trafficBreakdown(period);
  const offTop = traffic.parts.slice(1).reduce((a, b) => (b.value > a.value ? b : a), traffic.parts[1]);

  const periodButtons = ['7D', '30D', '90D'].map(p => `<button type="button" class="${period === p ? 'is-active' : ''}" data-action="set-perf-period" data-period="${p}" aria-pressed="${period === p}">${p}</button>`).join('');

  const kpis = `<div class="perf-kpis">
    ${perfKpiCard({ label: 'Listing views', icon: 'eye', value: views, suffix: `in ${meta.short}`, footLeft: `vs ${meta.prevViews} previous`, delta: deltaViews, footRight: fmtDelta(deltaViews) }, 1)}
    ${perfKpiCard({ label: 'Saves', icon: 'heart', value: saves, suffix: 'bookmarks', footLeft: `vs ${meta.prevSaves} previous`, delta: deltaSaves, footRight: fmtDelta(deltaSaves) }, 2)}
    ${perfKpiCard({ label: 'Shares', icon: 'share', value: shares, suffix: 'partner shares', footLeft: `vs ${meta.prevShares} previous`, delta: deltaShares, footRight: fmtDelta(deltaShares) }, 3)}
    ${perfKpiCard({ label: 'Booking requests', icon: 'inbox', value: pending, suffix: pending === 1 ? 'enquiry' : 'enquiries', footLeft: pending ? 'Waiting for your reply' : 'Nothing waiting right now', flat: true, footRight: pending ? 'Reply now' : 'All caught up' }, 4)}
  </div>`;

  const chartCard = `<section class="card chart-card chart-large col-8 reveal reveal-1" aria-label="Views over time">
    <div class="card-head">
      <div><h2 class="card-title">Views over time</h2><p class="card-sub">Daily visits to ${live ? esc(live.title) : 'your live stay'} · ${esc(meta.label.toLowerCase())}</p></div>
      <span class="chip chip-gold">${icon('eye', 13)} ${views} total</span>
    </div>
    ${live ? chartHtml({ id: `perf-${period}`, values, dates, height: 236, width: 640, unit: 'views', ariaLabel: `Daily views for the ${meta.label.toLowerCase()}: ${views} total` }) : `<div class="empty"><div class="empty-icon">${icon('chart', 26)}</div><h3 class="empty-title">No live stay to measure yet</h3><p class="empty-text">Views start counting as soon as your listing is live.</p></div>`}
    <div class="chart-legend"><span><i></i>Daily listing views</span><span>Hover or tap the chart to inspect any day</span></div>
  </section>`;

  const legendRows = traffic.parts.map(p => `<div class="legend-row">
      <span class="swatch" style="background:${p.color}"></span>
      <span class="legend-label">${esc(p.label)}</span>
      <span class="legend-val"><b>${Math.round(p.pct)}%</b> · ${p.value}</span>
    </div>`).join('');

  const trafficCard = `<section class="card traffic-card col-4 reveal reveal-2" aria-label="Traffic sources">
    <div class="card-head"><div><h2 class="card-title">Where views come from</h2><p class="card-sub">${esc(meta.label)} · first touch</p></div></div>
    <div class="donut-wrap">
      <div class="donut" style="background:${donutGradient(traffic.parts)}" role="img" aria-label="Traffic sources: ${traffic.parts.map(p => `${p.label} ${Math.round(p.pct)} percent`).join(', ')}"><div class="donut-center"><strong>${views}</strong><span>views</span></div></div>
      <div class="legend">${legendRows}</div>
    </div>
    <div class="traffic-note">${icon('info', 15)}<span>${esc(offTop.label)} brings ${Math.round(offTop.pct)}% of views this period — your strongest source beyond HAMLET itself.</span></div>
  </section>`;

  const funnelSteps = [
    { label: 'Listing views', value: views, icon: 'eye' },
    { label: 'Saves', value: saves, icon: 'heart' },
    { label: 'Shares', value: shares, icon: 'share' },
    { label: 'Booking requests', value: pending, icon: 'inbox' },
    { label: 'Confirmed stays', value: 0, icon: 'checkCircle' }
  ];
  const funnelRows = funnelSteps.map(step => {
    const pct = views ? (step.value / views) * 100 : 0;
    return `<div class="funnel-row">
      <div class="funnel-label">${icon(step.icon, 14)} ${esc(step.label)}</div>
      <div class="funnel-track"><div class="funnel-fill ${step.value === 0 ? 'is-zero' : ''}" style="width:${step.value === 0 ? 2 : Math.max(3, pct).toFixed(1)}%"></div></div>
      <div class="funnel-val">${step.value}</div>
    </div>`;
  }).join('');
  const saveRatio = saves ? Math.round(views / saves) : 0;
  const funnelNote = saves
    ? `About 1 in ${Math.max(2, saveRatio)} views turns into a save. A strong first photo, an honest headline and a shared link all lift this step.`
    : 'No saves in this period yet. A strong first photo, an honest headline and a shared link all help turn views into saves.';

  const funnelCard = `<section class="card funnel-card col-5 reveal reveal-2" aria-label="From views to bookings">
    <div class="card-head"><div><h2 class="card-title">From views to bookings</h2><p class="card-sub">How the last ${esc(meta.short)} move through your funnel</p></div><span class="card-kicker">${esc(period)}</span></div>
    <div class="funnel-list">${funnelRows}</div>
    <div class="funnel-note">${icon('sparkles', 15)}<span>${esc(funnelNote)}</span></div>
  </section>`;

  let peakIdx = 0;
  values.forEach((v, i) => { if (v > values[peakIdx]) peakIdx = i; });
  const peakDate = dates[peakIdx];
  const avg = views / values.length;
  const insights = [
    { icon: 'calendar', title: `${DOW_LONG[peakDate.getDay()]} was your peak day`, text: `${fmtDayMonth(peakDate)} drew ${values[peakIdx]} views — ${(values[peakIdx] - avg).toFixed(1)} above your daily average of ${avg.toFixed(1)}. Share a day or two before your best days to catch planners early.` },
    { icon: 'share', title: `${offTop.label} is your best off-platform channel`, text: `${Math.round(offTop.pct)}% of views this period (${offTop.value}) arrived via ${offTop.label}. Put your next share there first.` },
    { icon: 'heart', title: 'Saves are quietly compounding', text: `${plural(saves, 'guest', 'guests')} saved your stay in the last ${meta.short}. A save is a warm lead — it often comes back around before a booking does.` },
    { icon: 'bolt', title: `Views are ${deltaViews >= 0 ? 'up' : 'down'} ${Math.abs(deltaViews).toFixed(1)}%`, text: `${views} views this period against ${meta.prevViews} in the previous ${meta.short}. ${deltaViews >= 0 ? 'Keep the link in circulation to hold the trend.' : 'A fresh flyer and a Story re-share are the quickest way to turn it around.'}` }
  ];
  const insightItems = insights.map(it => `<div class="insight-item">
      <span class="insight-ic">${icon(it.icon, 14)}</span>
      <div class="insight-copy"><strong>${esc(it.title)}</strong><span>${esc(it.text)}</span></div>
    </div>`).join('');

  const insightsCard = `<section class="card insight-card col-7 reveal reveal-3" aria-label="Insights">
    <div class="card-head"><div><h2 class="card-title">What the numbers are telling you</h2><p class="card-sub">Plain-language reads from the selected period.</p></div></div>
    <div class="insight-list">${insightItems}</div>
    <div class="insight-foot">
      <span class="link-muted">Sample analytics for this prototype</span>
      <button class="link-gold" type="button" data-action="go" data-route="studio">Turn insights into a share ${icon('arrowRight', 14)}</button>
    </div>
  </section>`;

  const liveRows = state.listings.filter(l => l.status === 'live').map(l => `<tr>
      <td><div class="perf-table-thumb"><img src="${esc(photoOf(l))}" alt=""><div><strong>${esc(l.title)}</strong><span>${esc(l.area)}</span></div></div></td>
      <td>${listingChips(l)}</td>
      <td class="num strong">${naira(l.price)}<span style="color:var(--muted-2);font-weight:500;font-size:10.5px"> / night</span></td>
      <td class="num strong">${views}</td>
      <td class="num">${saves}</td>
      <td class="num">${shares}</td>
      <td class="num">${pending}</td>
      <td class="num"><a class="link-gold" href="${esc(l.url || LINKS.listing)}" target="_blank" rel="noopener noreferrer">View ${icon('arrowUpRight', 13)}</a></td>
    </tr>`).join('');

  const tableCard = `<section class="card perf-table-card" aria-label="Listing performance">
    <div class="card-head">
      <div><h2 class="card-title">Listing performance <span class="count">${liveCount()}</span></h2><p class="card-sub">Each live stay with its numbers for ${esc(meta.label.toLowerCase())}.</p></div>
      <span class="chip chip-muted">${esc(meta.label)}</span>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Stay</th><th>Status</th><th class="num">Rate</th><th class="num">Views</th><th class="num">Saves</th><th class="num">Shares</th><th class="num">Requests</th><th class="num">Marketplace</th></tr></thead>
        <tbody>${liveRows || '<tr><td colspan="8" style="text-align:center;color:var(--muted)">No live listings yet. Publish a stay to see its performance here.</td></tr>'}</tbody>
      </table>
    </div>
  </section>`;

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Performance</div>
        <h1 class="hero-title">What's working, <em>at a glance.</em></h1>
        <p class="hero-sub">A clear read on how guests find ${live ? esc(live.title) : 'your stay'} — where they come from, what they save, and where a small nudge goes a long way.</p>
      </div>
      <div class="page-actions">
        <div class="segmented" role="group" aria-label="Performance period">${periodButtons}</div>
      </div>
    </header>
    ${kpis}
    <div class="perf-grid">
      ${chartCard}
      ${trafficCard}
      ${funnelCard}
      ${insightsCard}
    </div>
    ${tableCard}
  </div>`;
}

APP_VIEWS.performance = performanceView;
