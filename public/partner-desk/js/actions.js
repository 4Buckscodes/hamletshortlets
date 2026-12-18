/* ==========================================================================
   HAMLET · Partner Desk — click actions and command handlers
   ========================================================================== */
'use strict';

/* --------------------------------------------------------------------------
   Shared helpers
   -------------------------------------------------------------------------- */
function setCalendarCursor(date) {
  ui.calCursor = { y: date.getFullYear(), m: date.getMonth() };
}

function focusCalendarDate(iso) {
  setTimeout(() => {
    const el = document.querySelector(`.cal-day[data-date="${iso}"]`);
    if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
  }, 90);
}

function openAddListing() {
  closeNotif();
  closeSidebar();
  openListingModal();
}

function openEditListing(id) {
  closeNotif();
  openListingModal(id);
}

async function copyLiveListingLink() {
  const live = liveListing();
  const url = live ? (live.url || LINKS.listing) : LINKS.listing;
  const ok = await copyText(url);
  if (ok) toast('Live listing link copied — ready to paste anywhere.', 'ok', 'copy');
  else toast('Clipboard is blocked here. Copy the link from your browser instead.', 'warn', 'copy');
}

function clampCalendarCursor() {
  const now = new Date();
  const min = new Date(now.getFullYear(), now.getMonth(), 1);
  const max = new Date(now.getFullYear() + 2, now.getMonth(), 1);
  const cur = new Date(ui.calCursor.y, ui.calCursor.m, 1);
  const fixed = cur < min ? min : cur > max ? max : cur;
  ui.calCursor = { y: fixed.getFullYear(), m: fixed.getMonth() };
}

/* --------------------------------------------------------------------------
   Listings
   -------------------------------------------------------------------------- */
function actionToggleNetwork(id) {
  const listing = (id && listingById(id)) || liveListing();
  if (!listing) return;
  listing.networkShare = !listing.networkShare;
  logActivity('network', listing.networkShare ? 'Opened stay to the partner network' : 'Closed stay to the partner network',
    listing.networkShare ? `${listing.title} can now be pitched by vetted HAMLET partners.` : `${listing.title} is now visible only to you.`);
  save();
  renderApp();
  toast(listing.networkShare ? 'Stay opened to the HAMLET partner network.' : 'Stay closed to the partner network.', listing.networkShare ? 'ok' : 'info', 'handshake');
}

function actionListingSubmit(id) {
  const listing = listingById(id);
  if (!listing || listing.status === 'live') return;
  if (listing.status === 'review') { toast('This listing is already with the review team.', 'info', 'send'); return; }
  listing.status = 'review';
  logActivity('submit', 'Listing submitted for review', `${listing.title} in ${listing.area} is waiting for the HAMLET review team.`);
  save();
  renderApp();
  toast('Submitted for review — the HAMLET team will take it from here.', 'ok', 'send');
}

function actionListingWithdraw(id) {
  const listing = listingById(id);
  if (!listing || listing.status !== 'review') return;
  listing.status = 'draft';
  logActivity('edit', 'Listing withdrawn to draft', `${listing.title} was moved back to draft for further edits.`);
  save();
  renderApp();
  toast('Moved back to draft — edit and resubmit whenever you’re ready.', 'info', 'edit');
}

function actionListingDeleteYes(id) {
  const listing = listingById(id);
  if (!listing || listing.status === 'live') { closeModal(); return; }
  state.listings = state.listings.filter(l => l.id !== listing.id);
  logActivity('delete', listing.status === 'review' ? 'Submission removed' : 'Draft listing deleted', `${listing.title} was removed from your desk.`);
  save();
  closeModal();
  renderApp();
  toast('Listing deleted from your desk.', 'info', 'trash');
}

/* --------------------------------------------------------------------------
   Share & Studio
   -------------------------------------------------------------------------- */
function studioListing() {
  return liveListing() || state.listings.find(l => l.photo) || state.listings[0] || null;
}

function studioChannel() {
  const ch = state.studio.channel;
  return CHANNELS.some(c => c.id === ch) ? ch : 'whatsapp';
}

async function actionStudioCopy(channel) {
  const listing = studioListing();
  if (!listing) return;
  const ch = channel || studioChannel();
  const copy = currentStudioCopy(listing, ch);
  const labels = { whatsapp: 'WhatsApp message', instagram: 'Instagram caption', x: 'X post', flyer: 'Flyer caption' };
  const ok = await copyText(copy);
  if (!ok) {
    toast('Clipboard is blocked here. Select the text in the box and copy it manually.', 'warn', 'copy');
    return;
  }
  recordShare(ch);
  renderApp();
  toast(`${labels[ch] || 'Message'} copied — paste it wherever you like.`, 'ok', 'copy');
}

function actionStudioOpen(channel) {
  const listing = studioListing();
  if (!listing) return;
  const ch = channel || studioChannel();
  const copy = currentStudioCopy(listing, ch);
  if (ch === 'whatsapp') {
    recordShare('whatsapp');
    renderApp();
    window.open(`https://wa.me/?text=${encodeURIComponent(copy)}`, '_blank', 'noopener,noreferrer');
    toast('Opening WhatsApp with your message ready to send.', 'ok', 'whatsapp');
    return;
  }
  if (ch === 'x') {
    recordShare('x');
    renderApp();
    const link = listingUrl(listing, 'x');
    const text = copy.length > 280 ? fitX(copy, link) : copy;
    window.open(`${LINKS.xIntent}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    toast('Opening X with your post ready to edit.', 'ok', 'xSocial');
    return;
  }
  if (ch === 'instagram') {
    recordShare('instagram');
    renderApp();
    window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    copyText(copy).then(ok => {
      if (ok) toast('Caption copied — paste it into your Story and add the link sticker.', 'ok', 'instagram');
      else toast('Opening Instagram. Copy your caption from the Studio box to paste it.', 'info', 'instagram');
    });
  }
}

function actionStudioReset() {
  const ch = studioChannel();
  delete state.studio.drafts[ch];
  save();
  renderApp();
  toast('Draft reset to the original copy.', 'info', 'refresh');
}

function actionStudioQr() {
  const listing = studioListing();
  if (!listing) return;
  const filename = `${slugify(listing.title) || 'hamlet-stay'}-qr.svg`;
  downloadQr(listingUrl(listing, 'flyer'), filename);
  toast('QR code downloaded — it opens your tracked stay link.', 'ok', 'qr');
}

function actionStudioPrint() {
  const listing = studioListing();
  if (!listing) return;
  recordShare('flyer');
  printFlyer(listing);
  renderApp();
  toast('Flyer ready — choose a printer or save it as a PDF.', 'ok', 'printer');
}

async function actionCopyTracked() {
  const listing = studioListing();
  if (!listing) return;
  const ch = studioChannel();
  const tracked = listingUrl(listing, ch);
  const ok = await copyText(tracked);
  if (!ok) { toast('Clipboard is blocked here. Long-press or right-click the link to copy it.', 'warn', 'copy'); return; }
  recordShare(ch);
  renderApp();
  const label = (CHANNELS.find(c => c.id === ch) || {}).label || 'Tracked';
  toast(`${label} tracked link copied — shares through it are counted.`, 'ok', 'link');
}

/* --------------------------------------------------------------------------
   Booking requests
   -------------------------------------------------------------------------- */
function actionRequestTab(tab) {
  if (!REQUEST_TABS.some(t => t.id === tab)) return;
  state.requestsTab = tab;
  save();
  renderApp();
  const btn = document.querySelector(`.request-tab[data-tab="${tab}"]`);
  if (btn) btn.focus({ preventScroll: true });
}

/* --------------------------------------------------------------------------
   Calendar
   -------------------------------------------------------------------------- */
function actionCalStep(delta) {
  const now = new Date();
  const cur = new Date(ui.calCursor.y, ui.calCursor.m + delta, 1);
  const min = new Date(now.getFullYear(), now.getMonth(), 1);
  const max = new Date(now.getFullYear() + 2, now.getMonth(), 1);
  if (cur < min || cur > max) return;
  ui.calCursor = { y: cur.getFullYear(), m: cur.getMonth() };
  renderApp();
}

function actionCalToday() {
  const now = new Date();
  ui.calCursor = { y: now.getFullYear(), m: now.getMonth() };
  renderApp();
}

function actionToggleDate(iso) {
  if (!iso) return;
  const today = startOfDay(new Date());
  const date = dateOf(iso);
  if (isNaN(date.getTime()) || date < today) {
    toast('Past nights can’t be changed.', 'info', 'calendar');
    return;
  }
  const blocked = state.calendar.blocked;
  const idx = blocked.indexOf(iso);
  let nowBlocked;
  if (idx >= 0) {
    blocked.splice(idx, 1);
    nowBlocked = false;
  } else {
    blocked.push(iso);
    blocked.sort();
    nowBlocked = true;
  }
  save();
  renderApp();
  const label = `${DOW_SHORT[date.getDay()]} ${fmtDayMonth(date)}`;
  if (nowBlocked) toast(`${label} blocked — guests can’t book that night.`, 'info', 'lock');
  else toast(`${label} opened for bookings.`, 'ok', 'checkCircle');
  focusCalendarDate(iso);
}

function actionBlockWeekend() {
  const todayIso = isoOf(startOfDay(new Date()));
  const weekend = nextWeekend(new Date()).map(isoOf).filter(d => d >= todayIso);
  const blocked = state.calendar.blocked;
  const toAdd = weekend.filter(d => !blocked.includes(d));
  if (!toAdd.length) {
    toast('This weekend is already blocked.', 'info', 'calendar');
    return;
  }
  blocked.push(...toAdd);
  blocked.sort();
  save();
  renderApp();
  toast(`Blocked ${plural(toAdd.length, 'night', 'nights')} this weekend.`, 'ok', 'lock');
}

function actionClearBlocked() {
  const todayIso = isoOf(startOfDay(new Date()));
  const futureCount = state.calendar.blocked.filter(d => d >= todayIso).length;
  if (!futureCount) {
    toast('There are no blocked nights to clear.', 'info', 'calendar');
    return;
  }
  state.calendar.blocked = state.calendar.blocked.filter(d => d < todayIso);
  save();
  renderApp();
  toast(`Cleared ${plural(futureCount, 'blocked night', 'blocked nights')} — every upcoming night is open.`, 'ok', 'refresh');
}

function actionCalendarJump(iso) {
  const date = dateOf(iso);
  if (isNaN(date.getTime())) return;
  setCalendarCursor(date);
  navigate('calendar');
  focusCalendarDate(iso);
}

/* --------------------------------------------------------------------------
   Owner–agent deals
   -------------------------------------------------------------------------- */
function readInviteName() {
  const el = document.getElementById('invite-name');
  return el ? el.value.trim().replace(/\s+/g, ' ') : '';
}

function logInvite(name, channel) {
  state.deals.invites.unshift({
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: name || 'Shared invite link',
    channel,
    ts: new Date().toISOString()
  });
  logActivity('invite', channel === 'whatsapp' ? 'Invite sent on WhatsApp' : 'Partner invite copied',
    name ? `${name} was invited to list or share a stay on HAMLET.` : 'Your invite link was copied, ready to send.');
  save();
}

async function actionDealInviteCopy() {
  const name = readInviteName();
  const message = inviteMessage(name);
  const ok = await copyText(message);
  if (!ok) {
    toast('Clipboard is blocked here. Select the invite text and copy it manually.', 'warn', 'copy');
    return;
  }
  logInvite(name, 'copy');
  closeModal();
  renderApp();
  toast('Invite copied — it’s logged as Invited in your pipeline.', 'ok', 'copy');
}

function actionDealInviteWhatsApp() {
  const name = readInviteName();
  const message = inviteMessage(name);
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  logInvite(name, 'whatsapp');
  closeModal();
  renderApp();
  toast('WhatsApp is opening with your invite — it’s logged in your pipeline.', 'ok', 'whatsapp');
}

async function actionInviteCopyLink() {
  const ok = await copyText(inviteLink());
  if (ok) toast('Invite link copied.', 'ok', 'link');
  else toast('Clipboard is blocked here. Copy the link from the field instead.', 'warn', 'copy');
}

/* --------------------------------------------------------------------------
   Earnings & referrals
   -------------------------------------------------------------------------- */
function referralCode() {
  return state.partner.referralCode || 'HAM-AR7K2';
}

async function actionCopyReferral() {
  const code = referralCode();
  const ok = await copyText(code);
  if (ok) toast(`Referral code ${code} copied.`, 'ok', 'gift');
  else toast(`Your referral code is ${code}.`, 'info', 'gift');
}

function actionReferralWhatsApp() {
  const code = referralCode();
  const text = `I list my stay on HAMLET and it’s been a calm way to take bookings directly. If you know a stay worth sharing, join me as a HAMLET Partner with my code ${code}:\n${inviteLink()}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  toast('Opening WhatsApp with your referral invite.', 'ok', 'whatsapp');
}

/* --------------------------------------------------------------------------
   Profile, payout & preferences
   -------------------------------------------------------------------------- */
function actionPayoutEdit() {
  ui.payoutEditing = true;
  renderApp();
  setTimeout(() => {
    const card = document.getElementById('payout-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const field = document.getElementById('po-bank');
    if (field) field.focus({ preventScroll: true });
  }, 60);
}

function actionPayoutCancel() {
  ui.payoutEditing = false;
  renderApp();
}

function actionTogglePref(key) {
  if (!key || !(key in state.prefs)) return;
  state.prefs[key] = !state.prefs[key];
  save();
  const title = (PREFS.find(p => p.key === key) || {}).title || 'Notification';
  renderApp();
  toast(`${title} turned ${state.prefs[key] ? 'on' : 'off'}.`, 'info', 'bell');
}

/* --------------------------------------------------------------------------
   Notifications
   -------------------------------------------------------------------------- */
function actionNotifReadAll() {
  const ids = getNotifications().map(n => n.id).concat(state.readNotifs);
  state.readNotifs = Array.from(new Set(ids));
  save();
  renderTopbar(currentRoute());
}

function actionNotifOpen(el) {
  const id = el.dataset.id;
  if (id && !state.readNotifs.includes(id)) {
    state.readNotifs.push(id);
    save();
  }
  navigate(el.dataset.route || 'overview', { focus: el.dataset.focus || null });
}

/* --------------------------------------------------------------------------
   Reset demo
   -------------------------------------------------------------------------- */
function actionResetYes() {
  state = defaultState();
  ui.payoutEditing = false;
  ui.modal = null;
  const now = new Date();
  ui.calCursor = { y: now.getFullYear(), m: now.getMonth() };
  save();
  closeModal();
  navigate('overview');
  toast('Demo reset — Abdul-Rasheed’s desk is back to its original state.', 'ok', 'refresh');
}

/* --------------------------------------------------------------------------
   Action map
   -------------------------------------------------------------------------- */
const ACTIONS = {
  'go': (el) => navigate(el.dataset.route || 'overview', { focus: el.dataset.focus || null }),
  'add-listing': () => openAddListing(),
  'edit-listing': (el) => openEditListing(el.dataset.id),
  'copy-link': () => copyLiveListingLink(),
  'close-sidebar': () => closeSidebar(),
  'open-sidebar': () => openSidebar(),
  'open-palette': () => openPalette(),
  'toggle-notifs': () => { ui.notifOpen = !ui.notifOpen; renderTopbar(currentRoute()); },
  'notif-read-all': () => actionNotifReadAll(),
  'notif-open': (el) => actionNotifOpen(el),
  'close-modal': () => closeModal(),
  'set-overview-period': (el) => { state.overviewPeriod = el.dataset.period === '30D' ? '30D' : '7D'; save(); renderApp(); },
  'set-perf-period': (el) => {
    const p = el.dataset.period;
    if (!['7D', '30D', '90D'].includes(p)) return;
    state.perfPeriod = p; save(); renderApp();
  },
  'toggle-network': (el) => actionToggleNetwork(el.dataset.id),
  'listing-submit': (el) => actionListingSubmit(el.dataset.id),
  'listing-withdraw': (el) => actionListingWithdraw(el.dataset.id),
  'listing-delete': (el) => openDeleteListingModal(el.dataset.id),
  'listing-delete-yes': (el) => actionListingDeleteYes(el.dataset.id),
  'studio-channel': (el) => {
    if (!CHANNELS.some(c => c.id === el.dataset.channel)) return;
    state.studio.channel = el.dataset.channel; save(); renderApp();
  },
  'studio-tone': (el) => {
    const tone = el.dataset.tone;
    if (!TONES.some(t => t.id === tone)) return;
    state.studio.tone = tone;
    delete state.studio.drafts[studioChannel()];
    save(); renderApp();
    const label = (TONES.find(t => t.id === tone) || {}).label || 'New';
    toast(`Tone set to ${label} — draft refreshed.`, 'info', 'sparkles');
  },
  'studio-reset': () => actionStudioReset(),
  'studio-copy': (el) => actionStudioCopy(el.dataset.channel),
  'studio-open': (el) => actionStudioOpen(el.dataset.channel),
  'studio-print': () => actionStudioPrint(),
  'studio-qr': () => actionStudioQr(),
  'copy-tracked': () => actionCopyTracked(),
  'request-tab': (el) => actionRequestTab(el.dataset.tab),
  'cal-prev': () => actionCalStep(-1),
  'cal-next': () => actionCalStep(1),
  'cal-today': () => actionCalToday(),
  'toggle-date': (el) => actionToggleDate(el.dataset.date),
  'calendar-jump': (el) => actionCalendarJump(el.dataset.date),
  'cal-block-weekend': () => actionBlockWeekend(),
  'cal-clear': () => actionClearBlocked(),
  'deal-invite-open': () => openInviteModal(),
  'deal-invite-copy': () => actionDealInviteCopy(),
  'deal-invite-whatsapp': () => actionDealInviteWhatsApp(),
  'invite-copy-link': () => actionInviteCopyLink(),
  'copy-referral': () => actionCopyReferral(),
  'referral-whatsapp': () => actionReferralWhatsApp(),
  'payout-edit': () => actionPayoutEdit(),
  'payout-cancel': () => actionPayoutCancel(),
  'toggle-pref': (el) => actionTogglePref(el.dataset.pref),
  'reset-confirm': () => openResetModal(),
  'reset-confirm-yes': () => actionResetYes()
};
