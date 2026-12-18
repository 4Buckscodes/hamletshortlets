/* ==========================================================================
   HAMLET · Partner Desk — Overview view
   ========================================================================== */
'use strict';

const ACT_ICONS = {
  live: 'eye', verified: 'shield', share: 'share', join: 'sparkles', listing: 'home',
  payout: 'bank', profile: 'user', submit: 'send', network: 'handshake', invite: 'users',
  calendar: 'calendar', delete: 'trash', draft: 'edit'
};

function bedroomLabel(listing) {
  return Number(listing.beds) > 0 ? plural(Number(listing.beds), 'bedroom', 'bedrooms') : 'Studio';
}

function overviewMiniCal() {
  const now = new Date();
  const today = startOfDay(now);
  const y = now.getFullYear(), m = now.getMonth();
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const blocked = new Set(state.calendar.blocked);
  const prefix = `${y}-${pad2(m + 1)}-`;
  const blockedCount = state.calendar.blocked.filter(d => d.startsWith(prefix) && dateOf(d) >= today).length;
  const live = liveListing();
  const weekend = nextWeekend(now);
  const weekendBlocked = weekend.filter(w => blocked.has(isoOf(w))).length;
  const weekendStatus = weekendBlocked === 0 ? 'Open' : weekendBlocked === weekend.length ? 'Blocked' : 'Partly open';
  let nextOpen = null;
  for (let i = 0; i < 60; i++) {
    const d = addDays(today, i);
    if (!blocked.has(isoOf(d))) { nextOpen = d; break; }
  }
  const nextOpenLabel = !nextOpen ? 'None soon' : isoOf(nextOpen) === isoOf(today) ? 'Today' : `${DOW_SHORT[nextOpen.getDay()]} ${fmtDayMonth(nextOpen)}`;
  const dows = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  let cells = dows.map(d => `<span class="minical-dow">${d}</span>`).join('');
  for (let i = 0; i < offset; i++) cells += '<span class="minical-day is-empty" aria-hidden="true"></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(y, m, d);
    const iso = isoOf(date);
    const isPast = date < today;
    const isToday = iso === isoOf(today);
    const isBlocked = blocked.has(iso);
    if (isPast) {
      cells += `<span class="minical-day is-past">${d}</span>`;
    } else {
      const cls = `minical-day${isToday ? ' is-today' : ''}${isBlocked ? ' is-blocked' : ''}`;
      const lbl = `${fmtLong(date)} — ${isBlocked ? 'blocked' : 'open'}`;
      cells += `<button type="button" class="${cls}" data-action="calendar-jump" data-date="${iso}" aria-label="${esc(lbl)}">${d}</button>`;
    }
  }
  return `<section class="card minical-card col-3" aria-label="Availability this month">
    <div class="minical-head">
      <div><div class="minical-month">${MONTHS[m]} ${y}</div><div class="minical-sub">${blockedCount ? `${plural(blockedCount, 'night', 'nights')} blocked` : 'All upcoming nights open'}</div></div>
      <button class="icon-btn is-bordered" type="button" data-action="go" data-route="calendar" aria-label="Open calendar" title="Open calendar">${icon('arrowUpRight', 15)}</button>
    </div>
    <div class="minical-grid">${cells}</div>
    <div class="minical-facts">
      <div><span>Next open night</span><b>${esc(nextOpenLabel)}</b></div>
      <div><span>This weekend</span><b>${esc(weekendStatus)}</b></div>
      <div><span>Nightly rate</span><b>${live ? naira(live.price) : '—'}</b></div>
    </div>
    <div class="minical-legend">
      <span><i class="legend-dot"></i>Today</span>
      <span><i class="legend-dot is-blocked"></i>Blocked</span>
      <span><i class="legend-dot is-open"></i>Open</span>
    </div>
  </section>`;
}

function overviewView() {
  const now = new Date();
  const today = startOfDay(now);
  const live = liveListing();
  const total = totalListings();
  const liveN = liveCount();
  const pending = pendingRequests();
  const drafts = draftCount();
  const review = reviewCount();
  const period = state.overviewPeriod === '30D' ? '30D' : '7D';
  const pmeta = PERIOD_META[period];
  const views = viewsTotal(period);
  const delta = pctDelta(views, pmeta.prevViews);
  const shares = shareCountByChannel('whatsapp') + shareCountByChannel('instagram') + shareCountByChannel('x') + shareCountByChannel('flyer');
  const liveFacts = live ? listingFacts(live) : null;
  const liveShort = liveFacts ? (live.area || '').split('·')[0].split(',')[0].trim() : '';

  let greetingSub = live ? `Your ${liveShort || 'Lagos'} stay is live and taking bookings.` : 'Your desk is ready when you are.';
  if (pending > 0) greetingSub += ` ${plural(pending, 'request is', 'requests are')} waiting for your reply.`;
  else greetingSub += ' Nothing needs your reply right now.';
  if (drafts + review > 0) greetingSub += ` ${plural(drafts + review, 'listing is', 'listings are')} still in your pipeline.`;
  greetingSub += " Here's what's moving across your desk today.";

  const moves = [
    { done: !!live, title: 'Publish your stay', sub: live ? `${live.title} is bookable on HAMLET.` : 'Add your first stay to get started.', doneLabel: 'Live', icon: 'home', action: 'add-listing' },
    { done: !!(live && live.verified), title: 'Pass listing review', sub: 'Photos, amenities and pricing checked by HAMLET.', doneLabel: 'Done', icon: 'shield', action: '' },
    { done: state.milestones.shared, title: 'Share your stay', sub: state.milestones.shared ? `${plural(state.shareEvents.length, 'share', 'shares')} sent with your tracked link.` : 'Copy a ready-made message from the Studio.', doneLabel: 'Shared', icon: 'share', action: 'go', route: 'studio' },
    { done: state.payout.connected, title: 'Connect payout', sub: state.payout.connected ? `${state.payout.bank} · ending ${String(state.payout.accountNumber).slice(-4)}` : 'Tell HAMLET where to send your earnings.', doneLabel: 'Connected', icon: 'bank', action: 'go', route: 'profile', focus: 'payout-card' }
  ];
  const doneCount = moves.filter(m => m.done).length;

  const pulseDates = chartDates(period);
  const pulseValues = viewsSeries(period);
  let peakIdx = 0;
  pulseValues.forEach((v, i) => { if (v > pulseValues[peakIdx]) peakIdx = i; });
  const peakDay = pulseDates[peakIdx] || today;
  const pulseInsight = `Views are ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta).toFixed(1)}% on the previous ${pmeta.short}. Strongest day: ${DOW_LONG[peakDay.getDay()]}, ${fmtDayMonth(peakDay)}.`;

  let statLiveFoot = live ? `${liveShort || 'Lagos'} stay · bookable now` : 'Add a stay to get started';
  if (drafts + review > 0) statLiveFoot = `${plural(drafts, 'draft', 'drafts')} · ${review} in review`;

  const statCards = `
    <div class="stats-grid">
      <article class="stat-card is-feature reveal reveal-1">
        ${icon('home', 128, 'stat-watermark')}
        <div class="stat-top">
          <div class="stat-label"><span class="stat-ic">${icon('home', 14)}</span><span>Live on marketplace</span></div>
          <span class="stat-flag ${liveN ? '' : 'is-quiet'}">${liveN ? 'Live now' : 'Nothing live'}</span>
        </div>
        <div class="stat-mid"><span class="stat-value">${liveN}</span><span class="stat-suffix">/ ${plural(total, 'listing', 'listings')}</span></div>
        <div class="stat-foot"><span>${esc(statLiveFoot)}</span></div>
      </article>
      <article class="stat-card reveal reveal-2">
        <div class="stat-top">
          <div class="stat-label"><span class="stat-ic">${icon('inbox', 14)}</span><span>Awaiting your reply</span></div>
          <span class="stat-flag ${pending ? '' : 'is-quiet'}">${pending ? 'Needs reply' : 'Inbox zero'}</span>
        </div>
        <div class="stat-mid"><span class="stat-value">${pending}</span><span class="stat-suffix">${pending === 1 ? 'request' : 'requests'}</span></div>
        <div class="stat-foot"><span>${pending ? 'Reply within 24 hours to keep guests warm' : "You're all caught up"}</span></div>
      </article>
      <article class="stat-card reveal reveal-3">
        <div class="stat-top">
          <div class="stat-label"><span class="stat-ic">${icon('shield', 14)}</span><span>Needs correction</span></div>
          <span class="stat-flag is-quiet">All clear</span>
        </div>
        <div class="stat-mid"><span class="stat-value">0</span><span class="stat-suffix">listings</span></div>
        <div class="stat-foot"><span>${plural(drafts, 'draft', 'drafts')} · ${review} in review</span></div>
      </article>
      <article class="stat-card reveal reveal-4">
        <div class="stat-top">
          <div class="stat-label"><span class="stat-ic">${icon('chart', 14)}</span><span>Listing views</span></div>
          <span class="stat-flag is-quiet">Last 30 days</span>
        </div>
        <div class="stat-mid"><span class="stat-value">${viewsTotal('30D')}</span><span class="stat-suffix">views</span></div>
        <div class="stat-foot">
          <span class="stat-trend">${icon('arrowUpRight', 13)} ${fmtDelta(pctDelta(viewsTotal('30D'), PERIOD_META['30D'].prevViews))}</span>
          ${sparkSvg(VIEWS_30, 'stat-spark')}
        </div>
      </article>
    </div>`;

  const spotlight = live ? `
    <section class="spotlight col-7 reveal reveal-1" aria-label="Your live stay">
      <img class="spotlight-img" src="${esc(photoOf(live))}" alt="${esc(live.title)} — interior">
      <div class="spotlight-shade"></div>
      <div class="spotlight-top">
        <span class="chip chip-live"><span class="pulse-dot"></span>Live on HAMLET</span>
        <div class="spotlight-tools">
          <a class="icon-btn is-glass" href="${esc(live.url || LINKS.listing)}" target="_blank" rel="noopener noreferrer" aria-label="View live listing on HAMLET" title="View on HAMLET">${icon('external', 16)}</a>
          <button class="icon-btn is-glass" type="button" data-action="go" data-route="studio" aria-label="Share this stay" title="Share this stay">${icon('share', 16)}</button>
        </div>
      </div>
      <div class="spotlight-body">
        <div class="spotlight-eyebrow">${icon('sparkles', 13)} Your spotlight stay</div>
        <h2 class="spotlight-title">${esc(live.title)}</h2>
        <div class="spotlight-meta">
          <span>${icon('mapPin', 14)} ${esc(live.area)}</span>
          <span>${icon('bed', 14)} ${esc(bedroomLabel(live))}</span>
          <span>${icon('bath', 14)} ${esc(plural(Number(live.baths) || 1, 'bath', 'baths'))}</span>
          <span>${icon('users', 14)} Sleeps ${Number(live.guests) || 2}</span>
        </div>
        <div class="spotlight-foot">
          <div class="spotlight-price"><strong>${naira(live.price)}</strong><span>/ night${Number(live.deposit) > 0 ? ` · ${naira(live.deposit)} caution` : ''}</span></div>
          <div class="spotlight-actions">
            <button class="btn btn-gold btn-sm" type="button" data-action="go" data-route="studio">${icon('share', 15)} Share stay</button>
            <button class="btn btn-glass btn-sm" type="button" data-action="edit-listing" data-id="${esc(live.id)}">${icon('edit', 14)} Edit</button>
          </div>
        </div>
      </div>
      <span class="spotlight-count">${viewsTotal('30D')} views · last 30 days</span>
    </section>` : `
    <section class="spotlight col-7 reveal reveal-1" aria-label="No live stay">
      <img class="spotlight-img" src="${IMG.hero}" alt="">
      <div class="spotlight-shade"></div>
      <div class="spotlight-top"><span class="chip chip-muted">Nothing live yet</span></div>
      <div class="spotlight-body">
        <div class="spotlight-eyebrow">${icon('sparkles', 13)} Your spotlight is waiting</div>
        <h2 class="spotlight-title">Your next stay starts here.</h2>
        <div class="spotlight-meta"><span>${icon('home', 14)} Add a listing</span><span>${icon('shield', 14)} HAMLET reviews every stay</span></div>
        <div class="spotlight-foot">
          <div class="spotlight-price"><strong>—</strong><span>no live stay</span></div>
          <div class="spotlight-actions"><button class="btn btn-gold btn-sm" type="button" data-action="add-listing">${icon('plus', 15)} Add a listing</button></div>
        </div>
      </div>
    </section>`;

  const shareCard = `
    <aside class="share-card paper col-5 reveal reveal-2" aria-label="Share and Studio">
      <div class="share-copy">
        <div class="share-top"><span class="paper-eyebrow">${icon('sparkles', 13)} Share &amp; Studio</span></div>
        <h2 class="paper-title share-title">Your stay, on <em>every status.</em></h2>
        <p class="paper-text share-text">One link, ready for WhatsApp, Instagram, X or a flyer by the door — written in your voice, not ours.</p>
        <div class="share-actions">
          <button class="btn btn-ink btn-sm" type="button" data-action="go" data-route="studio">${icon('share', 15)} Open Studio</button>
          <button class="btn btn-paper-ghost btn-sm" type="button" data-action="copy-link">${icon('copy', 14)} Copy link</button>
        </div>
        <div class="share-proof">
          <span class="ch-dots" aria-hidden="true"><span class="ch-dot">${icon('whatsapp', 11)}</span><span class="ch-dot">${icon('instagram', 11)}</span><span class="ch-dot">${icon('xSocial', 11)}</span></span>
          <span><strong>${shares}</strong> shares so far · every share is tracked</span>
        </div>
      </div>
      <div class="share-visual" aria-hidden="true">
        <div class="mini-flyer">
          <img src="${live ? esc(photoOf(live)) : IMG.hero}" alt="">
          <span class="mini-flyer-brand">HAMLET</span>
          <div class="mini-flyer-text"><span>Stay with HAMLET</span><strong>From ${naira(live ? live.price : 48000)} / night</strong></div>
        </div>
        <div class="mini-qr">${qrSvg(listingUrl(live, 'qr'))}<span class="mini-qr-cap">Scan to book</span></div>
      </div>
    </aside>`;

  const pulseCard = `
    <section class="card pulse-card col-5 reveal reveal-1" aria-label="Booking pulse">
      <div class="card-head">
        <div><h2 class="card-title">Booking pulse</h2><p class="card-sub">How often guests open your live stay</p></div>
        <div class="segmented" role="group" aria-label="Booking pulse period">
          <button type="button" class="${period === '7D' ? 'is-active' : ''}" data-action="set-overview-period" data-period="7D" aria-pressed="${period === '7D'}">7D</button>
          <button type="button" class="${period === '30D' ? 'is-active' : ''}" data-action="set-overview-period" data-period="30D" aria-pressed="${period === '30D'}">30D</button>
        </div>
      </div>
      <div class="pulse-topline">
        <div class="pulse-metric"><strong>${views}</strong><span>views · ${pmeta.short}</span></div>
        <span class="pulse-delta">${icon(delta >= 0 ? 'arrowUpRight' : 'arrowDownRight', 13)} ${fmtDelta(delta)} vs previous</span>
      </div>
      <div class="pulse-chart">
        ${live ? chartHtml({ id: `pulse-${period}`, values: pulseValues, dates: pulseDates, height: 212, width: 540, unit: 'views', ariaLabel: `${pmeta.label}: ${views} listing views` }) : ''}
      </div>
      <div class="card-foot">${icon('sparkles', 15)}<span>${pulseInsight} <button type="button" data-action="go" data-route="performance">See full performance →</button></span></div>
    </section>`;

  const movesList = moves.map((mv, i) => {
    if (mv.done) {
      return `<div class="move-item is-done">
        <span class="move-check">${icon('check', 14)}</span>
        <span class="move-copy"><span class="move-title">${esc(mv.title)}</span><span class="move-sub" style="display:block">${esc(mv.sub)}</span></span>
        <span class="move-done-label">${esc(mv.doneLabel)}</span>
      </div>`;
    }
    const attrs = mv.action === 'add-listing'
      ? 'data-action="add-listing"'
      : `data-action="go" data-route="${mv.route}"${mv.focus ? ` data-focus="${mv.focus}"` : ''}`;
    return `<button class="move-item" type="button" ${attrs}>
      <span class="move-check">${icon(mv.icon, 13)}</span>
      <span class="move-copy"><span class="move-title">${esc(mv.title)}</span><span class="move-sub" style="display:block">${esc(mv.sub)}</span></span>
      <span class="move-arrow">${icon('arrowRight', 15)}</span>
    </button>`;
  }).join('');

  const movesCard = `
    <section class="card moves-card col-4 reveal reveal-2" aria-label="Your next moves">
      <div class="card-head">
        <div><h2 class="card-title">Your next moves</h2><p class="card-sub">The fastest path from live to booked</p></div>
      </div>
      <div class="moves-progress">
        <div class="moves-bar" role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${doneCount}" aria-label="Setup progress"><span style="width:${(doneCount / 4) * 100}%"></span></div>
        <span class="moves-count">${doneCount} / 4 done</span>
      </div>
      <div class="moves-list">${movesList}</div>
      <div class="moves-foot">${icon('sparkles', 14)}<span>${doneCount === 4 ? "Your desk is fully set up. Keep sharing to stay in front of weekend planners." : 'Two small steps left. Complete desks tend to turn more views into bookings.'}</span></div>
    </section>`;

  const statusRank = { live: 0, review: 1, draft: 2 };
  const ordered = state.listings.slice().sort((a, b) => (statusRank[a.status] ?? 3) - (statusRank[b.status] ?? 3) || new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const stayRows = ordered.map(l => {
    const hasPhoto = !!l.photo;
    const meta = [
      `<span>${icon('mapPin', 13)} ${esc(l.area || 'Location to confirm')}</span>`,
      `<span>${icon('bed', 13)} ${esc(bedroomLabel(l))}</span>`,
      `<span>${icon('bath', 13)} ${esc(plural(Number(l.baths) || 1, 'bath', 'baths'))}</span>`,
      `<span>${icon('users', 13)} Sleeps ${Number(l.guests) || 1}</span>`
    ].join('');
    let actions = '';
    if (l.status === 'live') {
      actions = `<a class="icon-btn is-bordered" href="${esc(l.url || LINKS.listing)}" target="_blank" rel="noopener noreferrer" aria-label="View ${esc(l.title)} on HAMLET" title="View on HAMLET">${icon('external', 15)}</a>
        <button class="icon-btn is-bordered" type="button" data-action="edit-listing" data-id="${esc(l.id)}" aria-label="Edit ${esc(l.title)}" title="Edit listing">${icon('edit', 15)}</button>`;
    } else if (l.status === 'review') {
      actions = `<button class="btn btn-ghost btn-sm" type="button" data-action="listing-withdraw" data-id="${esc(l.id)}" title="Move back to draft">${icon('arrowLeft', 13)} Withdraw</button>
        <button class="icon-btn is-bordered" type="button" data-action="edit-listing" data-id="${esc(l.id)}" aria-label="Edit ${esc(l.title)}" title="Edit listing">${icon('edit', 15)}</button>`;
    } else {
      actions = `<button class="btn btn-ghost btn-sm" type="button" data-action="listing-submit" data-id="${esc(l.id)}" title="Submit for review">${icon('send', 13)} Submit</button>
        <button class="icon-btn is-bordered" type="button" data-action="edit-listing" data-id="${esc(l.id)}" aria-label="Edit ${esc(l.title)}" title="Edit listing">${icon('edit', 15)}</button>
        <button class="icon-btn is-bordered" type="button" data-action="listing-delete" data-id="${esc(l.id)}" aria-label="Delete ${esc(l.title)}" title="Delete draft">${icon('trash', 15)}</button>`;
    }
    const row = `<div class="stay-row">
      ${hasPhoto ? `<div class="stay-thumb"><img src="${esc(photoOf(l))}" alt=""></div>` : `<div class="stay-thumb is-empty" aria-hidden="true">${icon('home', 24)}</div>`}
      <div class="stay-info">
        <div class="stay-title">${esc(l.title)}</div>
        <div class="stay-meta">${meta}</div>
        <div class="stay-chips">${listingChips(l)}</div>
      </div>
      <div class="stay-side">
        <div class="stay-price">${Number(l.price) > 0 ? `<strong>${naira(l.price)}</strong><span>/ night</span>` : '<strong>—</strong><span>set a rate</span>'}</div>
        <div class="stay-actions">${actions}</div>
      </div>
    </div>`;
    if (l.status !== 'live') return row;
    return `${row}
      <div class="share-row">
        <div class="share-row-copy"><strong>Open to the HAMLET partner network</strong><span>Let other vetted partners pitch this stay and earn a share of the booking.</span></div>
        <button class="switch" type="button" role="switch" aria-checked="${l.networkShare ? 'true' : 'false'}" aria-label="Open to the HAMLET partner network" data-action="toggle-network" data-id="${esc(l.id)}"></button>
      </div>`;
  }).join('');

  const staysCard = `
    <section class="card stays-card col-8 reveal reveal-1" aria-label="Your stays">
      <div class="card-head">
        <div><h2 class="card-title">Your stays <span class="count">${total}</span></h2><p class="card-sub">Live listings, drafts and submissions — all in one place.</p></div>
        <button class="btn btn-ghost btn-sm" type="button" data-action="add-listing">${icon('plus', 15)} Add a listing</button>
      </div>
      ${stayRows || '<p class="card-sub">No stays yet. Add your first listing to get started.</p>'}
      <button class="add-dash" type="button" data-action="add-listing">${icon('plus', 16)} Add a listing — start with a draft</button>
    </section>`;

  const activityItems = state.activity.slice(0, 5).map(a => `<div class="activity-item">
      <span class="activity-ic">${icon(ACT_ICONS[a.type] || 'bolt', 15)}</span>
      <div class="activity-body"><div class="activity-title">${esc(a.title)}</div><div class="activity-detail">${esc(a.detail)}</div></div>
      <span class="activity-time">${esc(relTime(a.ts))}</span>
    </div>`).join('');

  const activityCard = `
    <section class="card activity-card col-4 reveal reveal-2" aria-label="Recent activity">
      <div class="card-head">
        <div><h2 class="card-title">Recent activity</h2><p class="card-sub">A quiet log of what's changed on your desk.</p></div>
      </div>
      <div class="activity-list">${activityItems}</div>
      <div class="activity-foot"><button class="link-gold" type="button" data-action="go" data-route="performance">See how views are tracking ${icon('arrowRight', 14)}</button></div>
    </section>`;

  return `<div class="page overview-page">
    <header class="page-head overview-head">
      <div class="page-head-copy">
        <div class="eyebrow">${icon('sparkles', 12)} ${esc(fmtLong(now))} · Partner desk</div>
        <h1 class="hero-title">${greetingFor(now)}, <em>${esc(state.partner.name)}</em>.</h1>
        <p class="hero-sub">${esc(greetingSub)}</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="go" data-route="studio">${icon('share', 16)} Share stay</button>
        <button class="btn btn-gold" type="button" data-action="add-listing">${icon('plus', 16)} Add a listing</button>
      </div>
    </header>
    ${statCards}
    <div class="overview-grid">
      ${spotlight}
      ${shareCard}
      ${pulseCard}
      ${movesCard}
      ${overviewMiniCal()}
      ${staysCard}
      ${activityCard}
    </div>
  </div>`;
}

APP_VIEWS.overview = overviewView;
