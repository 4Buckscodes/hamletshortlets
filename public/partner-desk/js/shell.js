/* ==========================================================================
   HAMLET · Partner Desk — shell, navigation, toasts, modal + command palette
   ========================================================================== */
'use strict';

const ROUTES = [
  { id: 'overview', label: 'Overview', group: 'Workspace', icon: 'dashboard' },
  { id: 'studio', label: 'Share & Studio', group: 'Workspace', icon: 'share' },
  { id: 'performance', label: 'Performance', group: 'Workspace', icon: 'chart' },
  { id: 'requests', label: 'Booking requests', group: 'Workspace', icon: 'inbox' },
  { id: 'calendar', label: 'Calendar', group: 'Grow', icon: 'calendar' },
  { id: 'deals', label: 'Owner–agent deals', group: 'Grow', icon: 'handshake' },
  { id: 'earnings', label: 'Earnings & referrals', group: 'Grow', icon: 'wallet' },
  { id: 'profile', label: 'Profile & payout', group: 'Account', icon: 'user' }
];
const ROUTE_IDS = ROUTES.map(r => r.id);

function currentRoute() {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0].trim();
  return ROUTE_IDS.includes(raw) ? raw : 'overview';
}

function navigate(route, opts = {}) {
  if (!ROUTE_IDS.includes(route)) route = 'overview';
  const same = currentRoute() === route;
  ui.pendingFocus = opts.focus || null;
  closeSidebar();
  closeNotif();
  closePalette();
  if (same) {
    renderApp();
    if (!opts.focus) window.scrollTo({ top: 0, behavior: 'auto' });
  } else {
    ui.scrollNext = !opts.focus;
    location.hash = `#/${route}`;
  }
}

/* --------------------------------------------------------------------------
   Sidebar
   -------------------------------------------------------------------------- */
function sidebarBadge(route) {
  if (route.id === 'requests') {
    const n = pendingRequests();
    return `<span class="nav-badge ${n ? 'is-hot' : 'is-ok'}">${n}</span>`;
  }
  return '';
}

function sidebarDot(route) {
  if (route.id === 'studio' && !state.milestones.shared) return '<span class="nav-dot" aria-hidden="true"></span>';
  if (route.id === 'profile' && !state.payout.connected) return '<span class="nav-dot" aria-hidden="true"></span>';
  return '';
}

function renderSidebar(active) {
  const root = $('#sidebar');
  if (!root) return;
  const p = state.partner;
  let nav = '';
  let lastGroup = '';
  ROUTES.forEach(r => {
    if (r.group !== lastGroup) {
      nav += `<div class="nav-label">${esc(r.group)}</div>`;
      lastGroup = r.group;
    }
    const isActive = r.id === active;
    nav += `<a class="nav-item ${isActive ? 'is-active' : ''}" href="#/${r.id}" ${isActive ? 'aria-current="page"' : ''}>
      ${icon(r.icon, 18)}<span class="nav-item-label">${esc(r.label)}</span>${sidebarBadge(r)}${sidebarDot(r)}
    </a>`;
  });
  const stays = totalListings();
  root.innerHTML = `
    <div class="brand-row">
      <a class="brand" href="#/overview" aria-label="HAMLET Partner Desk — overview">
        ${markSvg('brand-mark', '#ece7db', '#b8923a', 31)}
        <span class="brand-lockup"><span class="brand-word">HAMLET</span><span class="brand-sub">Partner Desk</span></span>
      </a>
      <button class="icon-btn side-close" type="button" data-action="close-sidebar" aria-label="Close menu">${icon('x', 19)}</button>
    </div>
    <button class="side-workspace" type="button" data-action="go" data-route="profile" aria-label="Open partner profile">
      <span class="avatar">${esc(initials(p.name))}</span>
      <span class="side-workspace-text">
        <span class="side-workspace-name">${esc(p.name)}</span>
        <span class="side-workspace-role">Partner · ${plural(stays, 'stay', 'stays')}</span>
      </span>
      <span class="chev">${icon('chevronDown', 15)}</span>
    </button>
    <nav class="side-nav" aria-label="Partner desk sections">${nav}</nav>
    <div class="side-spacer"></div>
    <div class="concierge">
      <div class="concierge-top">
        <div class="concierge-avatar">${icon('whatsapp', 15)}</div>
        <div class="concierge-title">Need a hand?</div>
      </div>
      <p class="concierge-copy">Your partner concierge replies on WhatsApp, usually within the hour.</p>
      <a class="concierge-link" href="${LINKS.whatsapp}" target="_blank" rel="noopener noreferrer">Message concierge ${icon('arrowUpRight', 13)}</a>
    </div>
    <div class="side-foot">
      <span class="side-foot-note">Prototype · sample data</span>
      <button class="side-foot-btn" type="button" data-action="reset-confirm" title="Reset demo data" aria-label="Reset demo data">${icon('refresh', 15)}</button>
    </div>`;
}

function openSidebar() {
  $('#sidebar')?.classList.add('is-open');
  const scrim = $('#scrim');
  if (scrim) { scrim.hidden = false; requestAnimationFrame(() => scrim.classList.add('is-open')); }
  document.body.classList.add('modal-open');
}

function closeSidebar() {
  const sb = $('#sidebar');
  if (!sb || !sb.classList.contains('is-open')) return;
  sb.classList.remove('is-open');
  const scrim = $('#scrim');
  if (scrim) {
    scrim.classList.remove('is-open');
    setTimeout(() => { if (!scrim.classList.contains('is-open')) scrim.hidden = true; }, 260);
  }
  if (!ui.modal && !ui.paletteOpen) document.body.classList.remove('modal-open');
}

/* --------------------------------------------------------------------------
   Notifications
   -------------------------------------------------------------------------- */
function getNotifications() {
  const list = [];
  const live = liveListing();
  if (live) {
    list.push({ id: 'live', icon: 'eye', title: 'Your stay is live', text: `${live.title} is bookable on HAMLET right now.`, time: 'This week', route: 'overview' });
  } else {
    list.push({ id: 'nolive', icon: 'home', title: 'Nothing is live yet', text: 'Submit a draft listing for review to start taking bookings.', time: 'Your stays', route: 'overview' });
  }
  if (!state.milestones.shared) {
    list.push({ id: 'share', icon: 'share', title: 'Your link is ready to share', text: 'Copy a ready-made message in Share & Studio — it takes about 20 seconds.', time: 'Suggested for you', route: 'studio' });
  }
  if (!state.payout.connected) {
    list.push({ id: 'payout', icon: 'bank', title: 'Connect your payout account', text: 'Add your bank details so earnings have somewhere to land.', time: 'Setup', route: 'profile', focus: 'payout-card' });
  }
  const pending = pendingRequests();
  if (pending > 0) {
    list.push({ id: 'requests', icon: 'inbox', title: `${plural(pending, 'request', 'requests')} awaiting your reply`, text: 'Guests are waiting to hear back about your stay.', time: 'Needs attention', route: 'requests' });
  }
  if (state.deals.invites.length) {
    list.push({ id: 'invites', icon: 'handshake', title: `${plural(state.deals.invites.length, 'partner invite', 'partner invites')} sent`, text: 'Your owner–agent invites are tracked in Deals.', time: 'Deals', route: 'deals' });
  }
  const notLive = draftCount() + reviewCount();
  if (notLive > 0) {
    list.push({ id: 'drafts', icon: 'layers', title: `${plural(notLive, 'listing', 'listings')} not live yet`, text: draftCount() ? 'Draft listings need submitting for review.' : 'A listing is in review with the HAMLET team.', time: 'Your stays', route: 'overview' });
  }
  return list;
}

function notifPopoverHtml() {
  const items = getNotifications();
  const unread = items.filter(n => !state.readNotifs.includes(n.id)).length;
  return `<div class="notif-pop" role="dialog" aria-label="Notifications">
    <div class="notif-head"><strong>Notifications${unread ? ` <span class="count">${unread}</span>` : ''}</strong>${unread ? '<button type="button" data-action="notif-read-all">Mark all read</button>' : ''}</div>
    ${items.map(n => {
      const isUnread = !state.readNotifs.includes(n.id);
      return `<button class="notif-item" type="button" data-action="notif-open" data-id="${n.id}" data-route="${n.route}" ${n.focus ? `data-focus="${n.focus}"` : ''}>
        <span class="notif-ic">${icon(n.icon, 16)}</span>
        <span class="notif-body">
          <span class="notif-title">${isUnread ? '<span class="dot"></span>' : ''}${esc(n.title)}</span>
          <span class="notif-text">${esc(n.text)}</span>
          <span class="notif-time">${esc(n.time)}</span>
        </span>
      </button>`;
    }).join('')}
  </div>`;
}

/* --------------------------------------------------------------------------
   Topbar
   -------------------------------------------------------------------------- */
function renderTopbar(active) {
  const root = $('#topbar');
  if (!root) return;
  const route = ROUTES.find(r => r.id === active) || ROUTES[0];
  const unread = getNotifications().filter(n => !state.readNotifs.includes(n.id)).length;
  root.innerHTML = `
    <div class="topbar-left">
      <button class="menu-btn" type="button" data-action="open-sidebar" aria-label="Open menu">${icon('menu', 20)}</button>
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a class="root" href="#/overview">Partner desk</a>
        <span class="sep">/</span>
        <span class="current">${esc(route.label)}</span>
      </nav>
    </div>
    <div class="topbar-right">
      <button class="topbar-search" type="button" data-action="open-palette" aria-label="Search the desk (Ctrl K)">
        ${icon('search', 15)}<span>Search the desk</span><kbd>Ctrl K</kbd>
      </button>
      <a class="topbar-link" href="${LINKS.marketplace}" target="_blank" rel="noopener noreferrer">Marketplace ${icon('external', 14)}</a>
      <button class="topbar-icon" type="button" data-action="toggle-notifs" aria-label="Notifications${unread ? `, ${unread} unread` : ''}" aria-expanded="${ui.notifOpen ? 'true' : 'false'}">
        ${icon('bell', 18)}${unread ? '<span class="unread"></span>' : ''}
      </button>
      <button class="avatar avatar-btn" type="button" data-action="go" data-route="profile" aria-label="Open profile">${esc(initials(state.partner.name))}</button>
      ${ui.notifOpen ? notifPopoverHtml() : ''}
    </div>`;
}

function closeNotif() {
  if (!ui.notifOpen) return;
  ui.notifOpen = false;
  renderTopbar(currentRoute());
}

/* --------------------------------------------------------------------------
   Toasts
   -------------------------------------------------------------------------- */
function toast(message, type = 'ok', iconName = '') {
  const root = $('#toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'ok' ? 'is-ok' : ''}`;
  const ic = iconName || (type === 'ok' ? 'checkCircle' : type === 'warn' ? 'alert' : type === 'bad' ? 'alert' : 'info');
  el.innerHTML = `<span class="toast-ic">${icon(ic, 16)}</span><span class="toast-msg"></span>`;
  $('.toast-msg', el).textContent = message;
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add('is-in'));
  const live = $('#live-region');
  if (live) live.textContent = message;
  setTimeout(() => {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 300);
  }, 3400);
}

/* --------------------------------------------------------------------------
   Modal
   -------------------------------------------------------------------------- */
function openModal(html) {
  const root = $('#modal-root');
  if (!root) return;
  ui.lastFocus = document.activeElement;
  ui.notifOpen = false;
  renderTopbar(currentRoute());
  root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>${html}</div>`;
  ui.modal = true;
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => {
    const modal = $('.modal', root);
    if (!modal) return;
    const target = $('[data-autofocus]', modal) || $('input:not([type="hidden"]):not([disabled]), select, textarea', modal) || $('.btn-gold', modal) || modal;
    if (target && typeof target.focus === 'function') target.focus();
  });
}

function closeModal() {
  const root = $('#modal-root');
  if (!root || !root.innerHTML) return;
  root.innerHTML = '';
  ui.modal = null;
  if (!ui.paletteOpen) document.body.classList.remove('modal-open');
  const prev = ui.lastFocus;
  ui.lastFocus = null;
  if (prev && document.contains(prev) && typeof prev.focus === 'function') {
    try { prev.focus({ preventScroll: true }); } catch (err) { /* noop */ }
  }
}

/* --------------------------------------------------------------------------
   Command palette (Ctrl/Cmd + K)
   -------------------------------------------------------------------------- */
const PALETTE_ITEMS = [
  ...ROUTES.map(r => ({ group: 'Go to', label: r.label, hint: r.id === 'overview' ? 'Your desk at a glance' : r.id === 'studio' ? 'Ready-made captions, flyers and QR' : r.id === 'performance' ? 'Views, saves, shares and sources' : r.id === 'requests' ? 'Guest enquiries and replies' : r.id === 'calendar' ? 'Open nights and blocked dates' : r.id === 'deals' ? 'Network sharing and commission calculator' : r.id === 'earnings' ? 'Balance, ledger and referral code' : 'Partner details, payout and alerts', icon: r.icon, route: r.id })),
  { group: 'Quick actions', label: 'Add a listing', hint: 'Create a new draft stay', icon: 'plus', action: 'add-listing' },
  { group: 'Quick actions', label: 'Copy listing link', hint: 'Copy your live HAMLET stay URL', icon: 'link', action: 'copy-listing' },
  { group: 'Quick actions', label: 'Share your stay', hint: 'Open Share & Studio', icon: 'share', route: 'studio' },
  { group: 'Quick actions', label: 'Open HAMLET marketplace', hint: 'hamlet.rest/stays', icon: 'external', href: LINKS.marketplace },
  { group: 'Quick actions', label: 'Message your concierge', hint: 'Chat on WhatsApp', icon: 'whatsapp', href: LINKS.whatsapp },
  { group: 'Quick actions', label: 'Reset demo data', hint: 'Restore the original Abdul-Rasheed desk', icon: 'refresh', action: 'reset-confirm' }
];

function paletteItems() {
  const q = ui.paletteQuery.trim().toLowerCase();
  if (!q) return PALETTE_ITEMS.slice();
  const terms = q.split(/\s+/);
  return PALETTE_ITEMS.filter(item => {
    const hay = `${item.group} ${item.label} ${item.hint}`.toLowerCase();
    return terms.every(t => hay.includes(t));
  });
}

function paletteListHtml() {
  const items = paletteItems();
  if (!items.length) return `<div class="palette-empty">No pages or actions match “${esc(ui.paletteQuery)}”.<br>Try “share”, “payout”, “calendar” or “listing”.</div>`;
  let html = '';
  let group = '';
  items.forEach((item, i) => {
    if (item.group !== group) { group = item.group; html += `<div class="palette-group">${esc(group)}</div>`; }
    html += `<button class="palette-item ${i === ui.paletteIndex ? 'is-active' : ''}" type="button" role="option" aria-selected="${i === ui.paletteIndex}" data-palette-index="${i}">
      <span class="p-ic">${icon(item.icon, 16)}</span>
      <span class="p-copy"><strong>${esc(item.label)}</strong><small>${esc(item.hint)}</small></span>
      <span class="p-go">${icon('arrowRight', 16)}</span>
    </button>`;
  });
  return html;
}

function renderPaletteList() {
  const list = $('#palette-list');
  if (!list) return;
  const items = paletteItems();
  ui.paletteIndex = clamp(ui.paletteIndex, 0, Math.max(0, items.length - 1));
  list.innerHTML = paletteListHtml();
  const active = $('.palette-item.is-active', list);
  if (active && typeof active.scrollIntoView === 'function') active.scrollIntoView({ block: 'nearest' });
}

function openPalette() {
  closeNotif();
  closeSidebar();
  ui.paletteOpen = true;
  ui.paletteQuery = '';
  ui.paletteIndex = 0;
  ui.lastFocus = document.activeElement;
  const root = $('#palette-root');
  if (!root) return;
  root.innerHTML = `<div class="palette-backdrop" data-palette-backdrop>
    <div class="palette" role="dialog" aria-modal="true" aria-label="Search the desk">
      <div class="palette-search">
        ${icon('search', 18)}
        <input id="palette-input" type="text" placeholder="Search pages and actions…" autocomplete="off" spellcheck="false" aria-label="Search pages and actions" aria-controls="palette-list">
        <kbd>ESC</kbd>
      </div>
      <div class="palette-list" id="palette-list" role="listbox"></div>
      <div class="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>
    </div>
  </div>`;
  document.body.classList.add('modal-open');
  renderPaletteList();
  const input = $('#palette-input');
  if (input) {
    input.addEventListener('input', () => { ui.paletteQuery = input.value; ui.paletteIndex = 0; renderPaletteList(); });
    input.addEventListener('keydown', ev => {
      const items = paletteItems();
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (items.length) { ui.paletteIndex = (ui.paletteIndex + 1) % items.length; renderPaletteList(); } }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (items.length) { ui.paletteIndex = (ui.paletteIndex - 1 + items.length) % items.length; renderPaletteList(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); runPaletteIndex(ui.paletteIndex); }
    });
    const list = $('#palette-list');
    if (list) {
      list.addEventListener('click', ev => {
        const btn = ev.target.closest('[data-palette-index]');
        if (btn) runPaletteIndex(Number(btn.dataset.paletteIndex));
      });
      list.addEventListener('pointermove', ev => {
        const btn = ev.target.closest('[data-palette-index]');
        if (btn && Number(btn.dataset.paletteIndex) !== ui.paletteIndex) {
          ui.paletteIndex = Number(btn.dataset.paletteIndex);
          $$('.palette-item', list).forEach(el => {
            const on = Number(el.dataset.paletteIndex) === ui.paletteIndex;
            el.classList.toggle('is-active', on);
            el.setAttribute('aria-selected', on ? 'true' : 'false');
          });
        }
      });
    }
    const backdrop = $('[data-palette-backdrop]');
    if (backdrop) backdrop.addEventListener('pointerdown', ev => { if (ev.target === backdrop) closePalette(); });
    requestAnimationFrame(() => input.focus());
  }
}

function closePalette() {
  if (!ui.paletteOpen) return;
  ui.paletteOpen = false;
  const root = $('#palette-root');
  if (root) root.innerHTML = '';
  if (!ui.modal) document.body.classList.remove('modal-open');
  const prev = ui.lastFocus;
  ui.lastFocus = null;
  if (prev && document.contains(prev) && typeof prev.focus === 'function') {
    try { prev.focus({ preventScroll: true }); } catch (err) { /* noop */ }
  }
}

function runPaletteIndex(index) {
  const item = paletteItems()[index];
  if (!item) return;
  closePalette();
  if (item.route) { navigate(item.route); return; }
  if (item.href) { window.open(item.href, '_blank', 'noopener,noreferrer'); return; }
  if (item.action === 'add-listing') openAddListing();
  else if (item.action === 'copy-listing') copyLiveListingLink();
  else if (item.action === 'reset-confirm') openResetModal();
}

/* --------------------------------------------------------------------------
   App render
   -------------------------------------------------------------------------- */
const APP_VIEWS = {};

function renderApp() {
  const route = currentRoute();
  renderSidebar(route);
  renderTopbar(route);
  const main = $('#main');
  const view = APP_VIEWS[route] || APP_VIEWS.overview;
  if (main && typeof view === 'function') {
    main.innerHTML = view();
    bindCharts(main);
  }
  const meta = ROUTES.find(r => r.id === route);
  document.title = `${meta ? meta.label : 'Partner Desk'} · HAMLET Partner Desk`;
  if (ui.pendingFocus) {
    const targetId = ui.pendingFocus;
    ui.pendingFocus = null;
    setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 70);
  } else if (ui.scrollNext) {
    ui.scrollNext = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}
