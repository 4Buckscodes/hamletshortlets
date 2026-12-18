/* ==========================================================================
   HAMLET · Partner Desk — forms, validation and live field updates
   ========================================================================== */
'use strict';

function setFieldError(form, name, hasError) {
  const field = form.querySelector(`[data-field="${name}"]`);
  if (!field) return;
  field.classList.toggle('has-error', !!hasError);
  const input = field.querySelector('.input, select, textarea, input');
  if (input) input.setAttribute('aria-invalid', hasError ? 'true' : 'false');
}

/* --------------------------------------------------------------------------
   Listing modal form
   -------------------------------------------------------------------------- */
function submitListingForm(form, submitter) {
  const value = name => String(form.elements[name] ? form.elements[name].value : '').trim();
  const editingId = form.dataset.id || '';
  const existing = editingId ? listingById(editingId) : null;
  const title = value('title').replace(/\s+/g, ' ');
  const area = value('area').replace(/\s+/g, ' ');
  const type = value('type') || 'Apartment';
  const beds = Number(value('beds'));
  const baths = Number(value('baths'));
  const guests = Number(value('guests'));
  const price = Number(value('price'));
  const depRaw = value('deposit');
  const deposit = depRaw === '' ? 0 : Number(depRaw);

  const errors = {};
  if (title.length < 2) errors.title = true;
  if (area.length < 2) errors.area = true;
  if (!type) errors.type = true;
  if (!Number.isInteger(beds) || beds < 0 || beds > 20) errors.beds = true;
  if (!Number.isInteger(baths) || baths < 0 || baths > 20) errors.baths = true;
  if (!Number.isInteger(guests) || guests < 1 || guests > 50) errors.guests = true;
  if (!Number.isFinite(price) || price < 1000) errors.price = true;
  if (!Number.isFinite(deposit) || deposit < 0) errors.deposit = true;

  ['title', 'area', 'type', 'beds', 'baths', 'guests', 'price', 'deposit'].forEach(n => setFieldError(form, n, !!errors[n]));
  const firstErr = Object.keys(errors)[0];
  if (firstErr) {
    const field = form.querySelector(`[data-field="${firstErr}"]`);
    const input = field ? field.querySelector('.input') : null;
    if (input) input.focus();
    return;
  }

  let mode = submitter && submitter.dataset.mode ? submitter.dataset.mode : '';
  if (!mode) mode = existing ? (existing.status === 'live' ? 'live' : 'draft') : 'draft';

  const payload = {
    title, area, type,
    beds: Math.round(beds), baths: Math.round(baths), guests: Math.round(guests),
    price: Math.round(price), deposit: Math.round(deposit)
  };

  if (existing) {
    const prevStatus = existing.status;
    Object.assign(existing, payload);
    let movedBack = false;
    if (prevStatus === 'live') {
      existing.status = 'live';
      logActivity('listing', 'Live listing updated', `${existing.title} details were saved.`);
    } else if (mode === 'review') {
      existing.status = 'review';
      logActivity('submit', prevStatus === 'review' ? 'Listing resubmitted for review' : 'Listing submitted for review', `${existing.title} is waiting for the HAMLET review team.`);
    } else {
      existing.status = 'draft';
      movedBack = prevStatus === 'review';
      logActivity('listing', movedBack ? 'Listing moved back to draft' : 'Draft listing updated', `${existing.title} was saved as a draft.`);
    }
    save();
    closeModal();
    renderApp();
    let msg = 'Listing saved.';
    let ic = 'checkCircle';
    if (prevStatus === 'live') msg = 'Live listing updated.';
    else if (mode === 'review') msg = prevStatus === 'review' ? 'Listing resubmitted for review.' : 'Listing submitted for review.';
    else if (movedBack) { msg = 'Changes saved — moved back to draft for review.'; ic = 'edit'; }
    toast(msg, 'ok', ic);
    return;
  }

  state.listingCounter = (Number(state.listingCounter) || 1) + 1;
  let newId = `stay-${state.listingCounter}`;
  while (listingById(newId)) { state.listingCounter += 1; newId = `stay-${state.listingCounter}`; }
  const status = mode === 'review' ? 'review' : 'draft';
  const listing = {
    id: newId,
    ...payload,
    status,
    verified: false,
    networkShare: false,
    photo: '',
    url: '',
    createdAt: new Date().toISOString()
  };
  state.listings.push(listing);
  if (status === 'review') {
    logActivity('submit', 'Listing submitted for review', `${title} in ${area} is waiting for the HAMLET review team.`);
  } else {
    logActivity('draft', 'New draft listing added', `${title} in ${area} is saved as a draft.`);
  }
  save();
  closeModal();
  renderApp();
  if (status === 'review') toast('Listing submitted — the review team will take it from here.', 'ok', 'send');
  else toast('Draft saved. Submit it whenever you’re ready.', 'ok', 'checkCircle');
}

/* --------------------------------------------------------------------------
   Profile form
   -------------------------------------------------------------------------- */
function submitProfileForm(form) {
  const value = name => String(form.elements[name] ? form.elements[name].value : '').trim();
  const name = value('name').replace(/\s+/g, ' ');
  const email = value('email');
  const phone = value('phone');
  const city = value('city').replace(/\s+/g, ' ');

  const errors = {};
  if (name.length < 2) errors.name = true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = true;
  if (phone && !/^[+\d][\d\s()-]{6,19}$/.test(phone)) errors.phone = true;
  if (city.length < 2) errors.city = true;

  ['name', 'email', 'phone', 'city'].forEach(n => setFieldError(form, n, !!errors[n]));
  const firstErr = Object.keys(errors)[0];
  if (firstErr) {
    const field = form.querySelector(`[data-field="${firstErr}"]`);
    const input = field ? field.querySelector('.input') : null;
    if (input) input.focus();
    return;
  }

  const before = JSON.stringify(state.partner);
  state.partner.name = name;
  state.partner.email = email;
  state.partner.phone = phone;
  state.partner.city = city;
  if (JSON.stringify(state.partner) !== before) {
    logActivity('profile', 'Profile updated', 'Your partner details were saved.');
  }
  save();
  renderApp();
  toast('Profile saved.', 'ok', 'checkCircle');
}

/* --------------------------------------------------------------------------
   Payout form
   -------------------------------------------------------------------------- */
function submitPayoutForm(form) {
  const value = name => String(form.elements[name] ? form.elements[name].value : '').trim();
  const bank = value('bank');
  const accountNumber = value('accountNumber').replace(/\D/g, '');
  const accountName = value('accountName').replace(/\s+/g, ' ');

  const errors = {};
  if (!bank) errors.bank = true;
  if (!/^\d{10}$/.test(accountNumber)) errors.accountNumber = true;
  if (accountName.length < 2) errors.accountName = true;

  ['bank', 'accountNumber', 'accountName'].forEach(n => setFieldError(form, n, !!errors[n]));
  const firstErr = Object.keys(errors)[0];
  if (firstErr) {
    const field = form.querySelector(`[data-field="${firstErr}"]`);
    const input = field ? field.querySelector('.input') : null;
    if (input) input.focus();
    return;
  }

  const wasConnected = !!state.payout.connected;
  state.payout = { connected: true, bank, accountNumber, accountName };
  ui.payoutEditing = false;
  logActivity('payout', wasConnected ? 'Payout details updated' : 'Payout account connected', `${bank} ending ${accountNumber.slice(-4)}.`);
  save();
  renderApp();
  toast(wasConnected ? 'Payout details updated.' : 'Payout account connected — earnings have somewhere to land.', 'ok', 'bank');
}

/* --------------------------------------------------------------------------
   Deals calculator
   -------------------------------------------------------------------------- */
function updateCalcFromDom() {
  const rateEl = $('#calc-rate');
  if (!rateEl) return;
  const nightsEl = $('#calc-nights');
  const commEl = $('#calc-commission');
  const cur = state.deals.calc || { rate: 48000, nights: 8, commission: 10 };
  const calc = {
    rate: Math.max(0, Number(rateEl.value) || 0),
    nights: clamp(Math.round(Number(nightsEl ? nightsEl.value : cur.nights) || 1), 1, 26),
    commission: clamp(Math.round(Number(commEl ? commEl.value : cur.commission) || 0), 5, 25)
  };
  state.deals.calc = calc;
  save();
  const out = calcOutputs(calc);
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('calc-rate-out', naira(out.rate));
  set('calc-nights-out', plural(out.nights, 'night', 'nights'));
  set('calc-commission-out', `${out.commission}%`);
  set('calc-gross', naira(out.gross));
  set('calc-owner', naira(out.ownerShare));
  set('calc-your', naira(out.yourCommission));
  set('calc-total', naira(out.yourCommission));
}

/* --------------------------------------------------------------------------
   Global input + change delegation
   -------------------------------------------------------------------------- */
function handleDocumentInput(ev) {
  const t = ev.target;
  if (!t || !t.matches) return;

  if (t.id === 'studio-copy') {
    const ch = t.dataset.channel;
    state.studio.drafts[ch] = t.value;
    save();
    const count = $('#studio-count');
    if (count) {
      count.textContent = studioCountLabel(ch, t.value);
      const limit = charLimitFor(ch);
      count.style.color = limit && t.value.length > limit ? 'var(--bad)' : '';
    }
    const live = liveListing();
    const preview = $('#studio-preview');
    if (live && preview && ['whatsapp', 'x', 'instagram'].includes(ch)) {
      preview.innerHTML = renderStudioPreview(ch, live, t.value);
    }
    return;
  }

  if (t.id === 'invite-name') {
    const msg = $('#invite-message');
    if (msg) msg.value = inviteMessage(t.value);
    return;
  }

  if (t.dataset && t.dataset.calc) {
    updateCalcFromDom();
    return;
  }

  if (t.id === 'po-acct') {
    const cleaned = t.value.replace(/\D/g, '').slice(0, 10);
    if (cleaned !== t.value) t.value = cleaned;
  }

  if (t.closest) {
    const field = t.closest('.field.has-error');
    if (field) {
      field.classList.remove('has-error');
      t.setAttribute('aria-invalid', 'false');
    }
  }
}

function handleDocumentChange(ev) {
  const t = ev.target;
  if (!t || !t.matches) return;

  if (t.matches('input[type="checkbox"][data-action="studio-price"]')) {
    state.studio.includePrice = !!t.checked;
    delete state.studio.drafts[state.studio.channel];
    save();
    renderApp();
    toast(t.checked ? 'Nightly rate added to the draft.' : 'Nightly rate removed from the draft.', 'info', 'sparkles');
    return;
  }

  if (t.id === 'calc-rate') {
    const v = Number(t.value);
    if (!Number.isFinite(v) || v < 1000) {
      const live = liveListing();
      t.value = Math.max(1000, live ? Number(live.price) || 48000 : 48000);
      updateCalcFromDom();
    }
  }
}
