/* ==========================================================================
   HAMLET · Partner Desk — Booking requests view
   ========================================================================== */
'use strict';

const REQUEST_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Needs reply' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'archived', label: 'Archived' }
];

function requestTabCounts() {
  const reqs = state.requests;
  return {
    all: reqs.length,
    pending: reqs.filter(r => r.status === 'pending').length,
    upcoming: reqs.filter(r => ['confirmed', 'upcoming'].includes(r.status)).length,
    archived: reqs.filter(r => ['archived', 'declined', 'expired'].includes(r.status)).length
  };
}

function requestsView() {
  const tab = REQUEST_TABS.some(t => t.id === state.requestsTab) ? state.requestsTab : 'all';
  const counts = requestTabCounts();
  const live = liveListing();
  const stayName = live ? live.title : 'your stay';

  const tabButtons = REQUEST_TABS.map(t => `<button class="request-tab ${t.id === tab ? 'is-active' : ''}" type="button" role="tab" aria-selected="${t.id === tab}" data-action="request-tab" data-tab="${t.id}">${esc(t.label)} <span class="n">${counts[t.id]}</span></button>`).join('');

  const emptyCopy = {
    all: {
      icon: 'inbox',
      title: 'All quiet on the booking front.',
      text: `No requests yet. When a guest asks about ${stayName}, you'll see it here — with their dates, guest count and a ready reply box.`,
      primary: { label: 'Open Share & Studio', icon: 'share', action: 'go', route: 'studio' },
      secondary: { label: 'View calendar', icon: 'calendar', action: 'go', route: 'calendar' }
    },
    pending: {
      icon: 'checkCircle',
      title: 'Nothing needs your reply.',
      text: "You're fully caught up. New requests land here the moment a guest asks about your stay, and we'll alert you by email and WhatsApp.",
      primary: { label: 'Open Share & Studio', icon: 'share', action: 'go', route: 'studio' },
      secondary: { label: 'View calendar', icon: 'calendar', action: 'go', route: 'calendar' }
    },
    upcoming: {
      icon: 'calendar',
      title: 'No confirmed stays yet.',
      text: 'When you accept a request and HAMLET confirms the booking, the stay will appear here with check-in details and payout status.',
      primary: { label: 'Open calendar', icon: 'calendar', action: 'go', route: 'calendar' },
      secondary: { label: 'Open Share & Studio', icon: 'share', action: 'go', route: 'studio' }
    },
    archived: {
      icon: 'layers',
      title: 'Nothing archived yet.',
      text: 'Declined, expired and past requests collect here so your inbox stays calm and your history stays intact.',
      primary: { label: 'Open Share & Studio', icon: 'share', action: 'go', route: 'studio' },
      secondary: { label: 'View calendar', icon: 'calendar', action: 'go', route: 'calendar' }
    }
  }[tab];

  // Future bookings (once requests can be accepted in later versions) would be rendered above this empty state.
  const list = state.requests.filter(r => {
    if (tab === 'all') return true;
    if (tab === 'pending') return r.status === 'pending';
    if (tab === 'upcoming') return ['confirmed', 'upcoming'].includes(r.status);
    return ['archived', 'declined', 'expired'].includes(r.status);
  });
  const listHtml = list.length
    ? list.map(r => `<div class="card" style="margin-top:14px;padding:16px 18px"><strong style="display:block;font-size:13.5px">${esc(r.guestName || 'Guest')}</strong><span class="card-sub">${esc(r.message || 'Booking request')}</span></div>`).join('')
    : `<div class="card requests-empty col-7 reveal reveal-1">
        <div class="empty">
          <div class="empty-icon">${icon(emptyCopy.icon, 28)}</div>
          <h2 class="empty-title">${esc(emptyCopy.title)}</h2>
          <p class="empty-text">${esc(emptyCopy.text)}</p>
          <div class="empty-actions">
            <button class="btn btn-gold" type="button" data-action="${emptyCopy.primary.action}" data-route="${emptyCopy.primary.route}">${icon(emptyCopy.primary.icon, 15)} ${esc(emptyCopy.primary.label)}</button>
            <button class="btn btn-ghost" type="button" data-action="${emptyCopy.secondary.action}" data-route="${emptyCopy.secondary.route}">${icon(emptyCopy.secondary.icon, 15)} ${esc(emptyCopy.secondary.label)}</button>
          </div>
        </div>
      </div>`;

  const flowCard = `<aside class="card request-flow col-5 reveal reveal-2" aria-label="What happens next">
    <div class="card-head">
      <div><h2 class="card-title">What happens next</h2><p class="card-sub">From first hello to confirmed stay.</p></div>
      <span class="card-kicker">3 steps</span>
    </div>
    <div class="flow-step">
      <span class="flow-num">1</span>
      <div class="flow-copy"><strong>A guest sends a request</strong><span>You get an email and WhatsApp alert the moment someone asks about ${esc(stayName)}.</span></div>
    </div>
    <div class="flow-step">
      <span class="flow-num">2</span>
      <div class="flow-copy"><strong>You reply from the desk</strong><span>Accept, decline or ask a question. Your reply time is shown on your partner profile.</span></div>
    </div>
    <div class="flow-step">
      <span class="flow-num">3</span>
      <div class="flow-copy"><strong>HAMLET confirms the booking</strong><span>Guest payment is held by HAMLET, and your payout is queued after check-in.</span></div>
    </div>
    <div class="req-includes" aria-label="Every request includes">
      <span class="chip chip-muted chip-tiny">Guest details</span>
      <span class="chip chip-muted chip-tiny">Dates &amp; nights</span>
      <span class="chip chip-muted chip-tiny">Guest count</span>
      <span class="chip chip-muted chip-tiny">Message thread</span>
    </div>
    <div class="flow-foot">Requests waiting on you show up as “Awaiting your reply” on your Overview, so nothing slips through.</div>
    <div class="request-pref">
      ${icon('bolt', 17)}
      <p><strong>Quick replies win bookings.</strong> Turn on booking alerts so a new enquiry never waits on you. <button class="link-gold" type="button" data-action="go" data-route="profile" data-focus="notifications-card">Turn on alerts ${icon('arrowRight', 12)}</button></p>
    </div>
  </aside>`;

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Booking requests</div>
        <h1 class="hero-title">Every enquiry, <em>in one place.</em></h1>
        <p class="hero-sub">When a guest asks about your stay, it lands here with their dates, guest count and everything you need to reply well.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="go" data-route="calendar">${icon('calendar', 16)} Open calendar</button>
        <button class="btn btn-gold" type="button" data-action="go" data-route="studio">${icon('share', 16)} Share your stay</button>
      </div>
    </header>
    <div class="request-tabs" role="tablist" aria-label="Filter booking requests">${tabButtons}</div>
    <div class="requests-grid">
      ${listHtml}
      ${flowCard}
    </div>
  </div>`;
}

APP_VIEWS.requests = requestsView;
