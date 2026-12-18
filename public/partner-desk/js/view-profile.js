/* ==========================================================================
   HAMLET · Partner Desk — Profile & payout view
   ========================================================================== */
'use strict';

const BANKS = [
  'Access Bank', 'Citibank', 'Ecobank', 'Fidelity Bank', 'First Bank of Nigeria', 'FCMB',
  'Guaranty Trust Bank (GTBank)', 'Keystone Bank', 'Kuda Microfinance Bank', 'Moniepoint MFB',
  'OPay', 'Polaris Bank', 'Stanbic IBTC Bank', 'Sterling Bank', 'Union Bank',
  'United Bank for Africa (UBA)', 'Unity Bank', 'Wema Bank', 'Zenith Bank'
];

const PREFS = [
  { key: 'bookingEmails', title: 'Booking requests by email', desc: 'An email the moment a guest asks about a stay.' },
  { key: 'bookingWhatsApp', title: 'Booking requests on WhatsApp', desc: 'A quick WhatsApp ping for new enquiries.' },
  { key: 'weeklyDigest', title: 'Weekly performance digest', desc: 'A Monday summary of views, saves and shares.' },
  { key: 'productUpdates', title: 'Partner product updates', desc: 'Occasional news, tips and owner–agent tools.' }
];

function profileView() {
  const p = state.partner;
  const po = state.payout;
  const connected = !!po.connected;
  const editing = !!ui.payoutEditing || !connected;
  const joined = new Date(state.joinedAt || Date.now());
  const live = liveListing();

  const profileCard = `<section class="card reveal reveal-1" aria-label="Partner profile">
    <div class="profile-head-row">
      <span class="avatar avatar-lg">${esc(initials(p.name))}</span>
      <div>
        <h3>${esc(p.name || 'Your profile')}</h3>
        <p>HAMLET Partner · Joined ${MONTHS[joined.getMonth()]} ${joined.getFullYear()}</p>
      </div>
    </div>
    <div class="profile-rule"></div>
    <form id="profile-form" novalidate autocomplete="off">
      <div class="form-grid">
        <div class="field" data-field="name">
          <label for="pf-name">Full name</label>
          <input class="input" id="pf-name" name="name" type="text" value="${esc(p.name)}" autocomplete="name" maxlength="60" required>
          <span class="field-error">Please add your name.</span>
        </div>
        <div class="field" data-field="email">
          <label for="pf-email">Email address</label>
          <input class="input" id="pf-email" name="email" type="email" value="${esc(p.email)}" autocomplete="email" maxlength="120" required>
          <span class="field-error">Enter a valid email address.</span>
        </div>
        <div class="field" data-field="phone">
          <label for="pf-phone">Phone number <span style="color:var(--muted-2);font-weight:500">(optional)</span></label>
          <input class="input" id="pf-phone" name="phone" type="tel" value="${esc(p.phone)}" autocomplete="tel" placeholder="+234 800 000 0000" maxlength="24">
          <span class="field-error">Enter a valid phone number.</span>
        </div>
        <div class="field" data-field="city">
          <label for="pf-city">Based in</label>
          <input class="input" id="pf-city" name="city" type="text" value="${esc(p.city)}" autocomplete="address-level2" placeholder="Lagos, Nigeria" maxlength="60">
          <span class="field-error">Add your city.</span>
        </div>
      </div>
      <div class="form-actions">
        <span class="form-hint">These details appear on your partner profile.</span>
        <button class="btn btn-gold" type="submit">${icon('check', 16)} Save profile</button>
      </div>
    </form>
  </section>`;

  const prefRows = PREFS.map(pref => `<div class="pref-row">
    <div class="pref-copy"><strong>${esc(pref.title)}</strong><span>${esc(pref.desc)}</span></div>
    <button class="switch" type="button" role="switch" aria-checked="${state.prefs[pref.key] ? 'true' : 'false'}" aria-label="${esc(pref.title)}" data-action="toggle-pref" data-pref="${pref.key}"></button>
  </div>`).join('');

  const notificationsCard = `<section class="card reveal reveal-2" id="notifications-card" aria-label="Notifications">
    <div class="card-icon-title">
      <span class="ci">${icon('bell', 17)}</span>
      <div><h3>Notifications</h3><p>Choose how HAMLET gets in touch about your desk.</p></div>
    </div>
    <div class="pref-list">${prefRows}</div>
  </section>`;

  const bankOptions = ['<option value="">Choose your bank</option>'].concat(BANKS.map(b => `<option value="${esc(b)}" ${po.bank === b ? 'selected' : ''}>${esc(b)}</option>`)).join('');

  const connectedBanner = connected ? `<div class="payout-connected">
    <span class="bank-mark">${icon('bank', 18)}</span>
    <div class="payout-connected-copy"><strong>${esc(po.bank)} · •••• ${esc(String(po.accountNumber).slice(-4))}</strong><span>${esc(po.accountName)}</span></div>
  </div>` : '';

  const payoutForm = `<form id="payout-form" novalidate autocomplete="off">
    <div class="form-grid" style="grid-template-columns:1fr;gap:14px">
      <div class="field" data-field="bank">
        <label for="po-bank">Bank</label>
        <select class="input" id="po-bank" name="bank" required>${bankOptions}</select>
        <span class="field-error">Choose your bank.</span>
      </div>
      <div class="field" data-field="accountNumber">
        <label for="po-acct">Account number</label>
        <input class="input" id="po-acct" name="accountNumber" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="20" value="${esc(po.accountNumber)}" placeholder="10-digit NUBAN" autocomplete="off" required>
        <span class="field-hint">Your 10-digit NUBAN account number.</span>
        <span class="field-error">Enter a valid 10-digit account number.</span>
      </div>
      <div class="field" data-field="accountName">
        <label for="po-name">Account name</label>
        <input class="input" id="po-name" name="accountName" type="text" value="${esc(po.accountName)}" placeholder="As it appears at your bank" maxlength="80" required>
        <span class="field-error">Add the account name.</span>
      </div>
    </div>
    <div class="form-actions">
      ${connected ? `<button class="btn btn-quiet btn-sm" type="button" data-action="payout-cancel">Cancel</button>` : ''}
      <button class="btn btn-gold" type="submit" ${connected ? '' : 'style="width:100%"'}>${icon('shield', 16)} ${connected ? 'Save new details' : 'Connect payout account'}</button>
    </div>
    <p class="field-hint" style="margin-top:12px">Prototype only — bank details stay in this browser and are never sent anywhere.</p>
  </form>`;

  const payoutCard = `<section class="card reveal reveal-3" id="payout-card" aria-label="Payout account">
    <div class="card-icon-title">
      <span class="ci">${icon('bank', 17)}</span>
      <div><h3>Payout account</h3><p>Where HAMLET sends your earnings.</p></div>
      <span class="chip ${connected ? 'chip-ok' : 'chip-warn'}">${connected ? 'Connected' : 'Not connected'}</span>
    </div>
    ${connectedBanner}
    ${editing ? payoutForm : `<button class="btn btn-ghost btn-block" type="button" data-action="payout-edit">${icon('edit', 15)} Update payout details</button>`}
  </section>`;

  const prototypeCard = `<section class="card reveal reveal-4" aria-label="Prototype data">
    <div class="card-icon-title">
      <span class="ci">${icon('info', 17)}</span>
      <div><h3>Prototype data</h3><p>How this demo behaves.</p></div>
    </div>
    <p class="card-sub">This is a working prototype. Listings, shares, availability and profile changes are saved in this browser only and nothing is sent to HAMLET.</p>
    <div class="profile-foot">
      <span>Want a clean slate?</span>
      <button class="btn btn-danger btn-sm" type="button" data-action="reset-confirm">${icon('refresh', 14)} Reset demo data</button>
    </div>
  </section>`;

  return `<div class="page">
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Profile &amp; payout</div>
        <h1 class="hero-title">Your desk, <em>your details.</em></h1>
        <p class="hero-sub">Keep your partner profile current, choose how HAMLET reaches you, and tell us where to send your earnings.</p>
      </div>
      <div class="page-actions">
        ${live ? `<a class="btn btn-ghost" href="${esc(live.url || LINKS.listing)}" target="_blank" rel="noopener noreferrer">${icon('external', 16)} View public stay</a>` : ''}
      </div>
    </header>
    <div class="profile-grid">
      <div class="profile-main">${profileCard}${notificationsCard}</div>
      <div class="profile-side">${payoutCard}${prototypeCard}</div>
    </div>
  </div>`;
}

APP_VIEWS.profile = profileView;
