/* ==========================================================================
   HAMLET · Partner Desk — helpers, state and persisted demo data
   ========================================================================== */
'use strict';

const STORAGE_KEY = 'hamlet-partner-desk-v1';
const LINKS = {
  listing: 'https://hamlet.rest/stays/spacious-shortlet-apartment-akoka-yaba-4002928a',
  marketplace: 'https://hamlet.rest/stays',
  whatsapp: 'https://wa.me/2348104363712',
  instagram: 'https://www.instagram.com/hamletrest/',
  xIntent: 'https://twitter.com/intent/tweet'
};
const IMG = {
  hero: 'assets/images/akoka-1.jpg',
  bedroom: 'assets/images/akoka-2.jpg',
  kitchen: 'assets/images/akoka-3.jpg',
  bath: 'assets/images/akoka-4.jpg',
  room: 'assets/images/akoka-5.jpg',
  room2: 'assets/images/akoka-6.jpg'
};

/* --------------------------------------------------------------------------
   Small utilities
   -------------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const pad2 = n => String(n).padStart(2, '0');
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isoOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dateOf = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const naira = n => `₦${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const nairaShort = n => Number(n) >= 1000000 ? `₦${(Number(n) / 1000000).toFixed(1).replace(/\.0$/, '')}m` : naira(n);

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'AR';
  return (parts[0][0] + (parts[1] ? parts[1][0] : (parts[0][1] || ''))).toUpperCase();
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const fmtDayMonth = d => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
const fmtLong = (d, withYear = false) => `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
const fmtMonthYear = (y, m) => `${MONTHS[m]} ${y}`;

function relTime(value) {
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d}d ago`;
  const dt = new Date(t);
  return fmtDayMonth(dt);
}

function greetingFor(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function nextWeekend(now = new Date()) {
  const base = startOfDay(now);
  const dow = base.getDay();
  if (dow === 0) return [base];
  const untilSat = (6 - dow + 7) % 7;
  const sat = addDays(base, untilSat);
  return [sat, addDays(sat, 1)];
}

function slugify(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/* --------------------------------------------------------------------------
   State
   -------------------------------------------------------------------------- */
function defaultState() {
  const now = new Date();
  const nowMs = Date.now();
  const weekend = nextWeekend(now).map(isoOf);
  const joined = addDays(startOfDay(now), -6).toISOString();
  return {
    version: 1,
    partner: {
      name: 'Abdul-Rasheed',
      email: 'abdulrasheed@example.com',
      phone: '',
      city: 'Lagos, Nigeria',
      referralCode: 'HAM-AR7K2'
    },
    joinedAt: joined,
    listings: [{
      id: 'akoka',
      title: 'Spacious Shortlet Apartment @Akoka',
      area: 'Akoka · Yaba, Lagos',
      type: 'Apartment',
      beds: 1,
      baths: 1,
      guests: 2,
      price: 48000,
      deposit: 50000,
      status: 'live',
      verified: true,
      networkShare: true,
      photo: IMG.hero,
      url: LINKS.listing,
      createdAt: addDays(startOfDay(now), -5).toISOString()
    }],
    requests: [],
    requestsTab: 'all',
    calendar: { blocked: weekend },
    deals: {
      invites: [],
      calc: { rate: 48000, nights: 8, commission: 10 }
    },
    payout: { connected: false, bank: '', accountNumber: '', accountName: '' },
    prefs: { bookingEmails: true, bookingWhatsApp: true, weeklyDigest: true, productUpdates: false },
    studio: { channel: 'whatsapp', tone: 'warm', includePrice: true, drafts: {} },
    overviewPeriod: '7D',
    perfPeriod: '30D',
    milestones: { shared: false },
    shareEvents: [],
    sharesBase: { whatsapp: 6, instagram: 3, x: 1, flyer: 2 },
    activity: [
      { id: 'seed-live', type: 'live', title: 'Listing went live', detail: 'Spacious Shortlet Apartment @Akoka is now bookable on HAMLET.', ts: new Date(nowMs - 1000 * 60 * 60 * 41).toISOString() },
      { id: 'seed-verified', type: 'verified', title: 'Listing verified', detail: 'Photos, amenities and pricing were checked by the HAMLET team.', ts: new Date(nowMs - 1000 * 60 * 60 * 67).toISOString() },
      { id: 'seed-join', type: 'join', title: 'Welcome to HAMLET Partners', detail: 'Abdul-Rasheed set up the partner desk.', ts: joined }
    ],
    readNotifs: [],
    listingCounter: 1
  };
}

function loadState() {
  const d = defaultState();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw || raw.version !== 1) return d;
    const s = Object.assign({}, d, raw);
    s.partner = Object.assign({}, d.partner, raw.partner || {});
    s.calendar = Object.assign({}, d.calendar, raw.calendar || {});
    if (!Array.isArray(s.calendar.blocked)) s.calendar.blocked = d.calendar.blocked;
    s.deals = Object.assign({}, d.deals, raw.deals || {});
    s.deals.calc = Object.assign({}, d.deals.calc, (raw.deals && raw.deals.calc) || {});
    if (!Array.isArray(s.deals.invites)) s.deals.invites = [];
    s.payout = Object.assign({}, d.payout, raw.payout || {});
    s.prefs = Object.assign({}, d.prefs, raw.prefs || {});
    s.studio = Object.assign({}, d.studio, raw.studio || {});
    if (!s.studio.drafts || typeof s.studio.drafts !== 'object') s.studio.drafts = {};
    s.milestones = Object.assign({}, d.milestones, raw.milestones || {});
    s.sharesBase = Object.assign({}, d.sharesBase, raw.sharesBase || {});
    if (!Array.isArray(s.listings)) s.listings = d.listings;
    if (!Array.isArray(s.activity)) s.activity = d.activity;
    if (!Array.isArray(s.shareEvents)) s.shareEvents = [];
    if (!Array.isArray(s.readNotifs)) s.readNotifs = [];
    if (!Array.isArray(s.requests)) s.requests = [];
    return s;
  } catch (err) {
    return d;
  }
}

let state = loadState();
const ui = {
  payoutEditing: false,
  notifOpen: false,
  modal: null,
  paletteOpen: false,
  paletteQuery: '',
  paletteIndex: 0,
  calCursor: { y: new Date().getFullYear(), m: new Date().getMonth() },
  lastFocus: null,
  pendingFocus: null,
  scrollNext: false
};

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* storage may be unavailable on file:// */ }
}

function logActivity(type, title, detail) {
  state.activity.unshift({ id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, type, title, detail, ts: new Date().toISOString() });
  if (state.activity.length > 18) state.activity.length = 18;
}

/* --------------------------------------------------------------------------
   Listing helpers
   -------------------------------------------------------------------------- */
const liveListing = () => state.listings.find(l => l.status === 'live') || null;
const listingById = id => state.listings.find(l => String(l.id) === String(id)) || null;
const countByStatus = status => state.listings.filter(l => l.status === status).length;
const pendingRequests = () => state.requests.filter(r => r.status === 'pending').length;
const totalListings = () => state.listings.length;
const liveCount = () => countByStatus('live');
const draftCount = () => countByStatus('draft');
const reviewCount = () => countByStatus('review');

function listingUrl(listing, channel = '') {
  if (!listing || !listing.url) return LINKS.marketplace;
  if (!channel) return listing.url;
  const camp = slugify(state.partner.name) || 'partner';
  return `${listing.url}?utm_source=partner_desk&utm_medium=${encodeURIComponent(channel)}&utm_campaign=${camp}`;
}

function listingChips(listing) {
  if (listing.status === 'live') return `<span class="chip chip-live"><span class="pulse-dot"></span>Live</span>${listing.verified ? '<span class="chip chip-ok">Verified</span>' : ''}<span class="chip chip-muted">On HAMLET</span>`;
  if (listing.status === 'review') return '<span class="chip chip-info">In review</span><span class="chip chip-gold">Submitted</span>';
  return '<span class="chip chip-muted">Draft</span><span class="chip chip-gold">Not submitted</span>';
}

/* --------------------------------------------------------------------------
   Analytics — deterministic sample data anchored to today
   -------------------------------------------------------------------------- */
const VIEWS_30 = [7, 6, 8, 6, 7, 5, 9, 7, 6, 8, 7, 6, 5, 8, 9, 7, 6, 8, 7, 6, 9, 8, 7, 5, 7, 6, 9, 8, 7, 10];
const SAVES_30 = [0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1];
const TRAFFIC_BASE = {
  '7D': [24, 11, 10, 7],
  '30D': [98, 47, 41, 28],
  '90D': [198, 95, 82, 56]
};
const TRAFFIC_META = [
  { key: 'marketplace', label: 'Marketplace', color: '#d4b268' },
  { key: 'instagram', label: 'Instagram', color: '#e7dcc5' },
  { key: 'whatsapp', label: 'WhatsApp / direct', color: '#7c9dc4' },
  { key: 'other', label: 'X & other', color: '#5d708b' }
];
const PERIOD_META = {
  '7D': { days: 7, label: 'Last 7 days', short: '7 days', prevViews: 51, prevSaves: 3, prevShares: 2 },
  '30D': { days: 30, label: 'Last 30 days', short: '30 days', prevViews: 186, prevSaves: 16, prevShares: 10 },
  '90D': { days: 90, label: 'Last 90 days', short: '90 days', prevViews: 388, prevSaves: 27, prevShares: 16 }
};

const VIEWS_90 = (() => {
  const first60 = Array.from({ length: 60 }, (_, i) => (((i * 17) % 60) < 37 ? 4 : 3));
  return first60.concat(VIEWS_30);
})();
const VIEWS_7 = VIEWS_30.slice(-7);

function seriesDate(period, index, total) {
  const days = PERIOD_META[period].days;
  const today = startOfDay(new Date());
  const offset = total - 1 - index;
  return addDays(today, -offset);
}
// Align series dates so the newest point is today regardless of offset differences.
function chartDates(period) {
  const meta = PERIOD_META[period];
  const today = startOfDay(new Date());
  return Array.from({ length: meta.days }, (_, i) => addDays(today, -(meta.days - 1 - i)));
}

function viewsSeries(period) {
  if (period === '7D') return VIEWS_7.slice();
  if (period === '90D') return VIEWS_90.slice();
  return VIEWS_30.slice();
}

function viewsTotal(period) {
  return viewsSeries(period).reduce((a, b) => a + b, 0);
}

function savesTotal(period) {
  if (period === '7D') return 4;
  if (period === '90D') return 31;
  return 18;
}

function shareActionsInPeriod(period) {
  const now = Date.now();
  const days = PERIOD_META[period].days;
  return state.shareEvents.filter(e => now - new Date(e.ts).getTime() <= days * 86400000).length;
}

function sharesTotal(period) {
  const base = period === '7D' ? 3 : period === '90D' ? 19 : 12;
  return base + shareActionsInPeriod(period);
}

function allSharesAdded() {
  return state.shareEvents.length;
}

function shareCountByChannel(channel) {
  return (Number(state.sharesBase[channel]) || 0) + state.shareEvents.filter(e => e.channel === channel).length;
}

function trafficBreakdown(period) {
  const base = TRAFFIC_BASE[period].slice();
  const extra = shareActionsInPeriod(period);
  // New partner shares land in the WhatsApp / direct bucket first; overflow goes to X & other.
  base[2] += Math.min(extra, 6);
  if (extra > 6) base[3] += extra - 6;
  const total = base.reduce((a, b) => a + b, 0);
  return { total, parts: TRAFFIC_META.map((m, i) => ({ ...m, value: base[i], pct: total ? (base[i] / total) * 100 : 0 })) };
}

function pctDelta(current, previous) {
  if (!previous) return 0;
  return ((current - previous) / previous) * 100;
}

function fmtDelta(v) {
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(1)}%`;
}

function recordShare(channel) {
  const wasShared = state.milestones.shared;
  state.shareEvents.unshift({ channel, ts: new Date().toISOString() });
  state.milestones.shared = true;
  const labels = { whatsapp: 'WhatsApp', instagram: 'Instagram', x: 'X', flyer: 'a flyer' };
  logActivity('share', `Shared on ${labels[channel] || 'a partner channel'}`, `Your stay link went out with tracked UTM tags${wasShared ? '' : ' — nice first share'}.`);
  save();
}
