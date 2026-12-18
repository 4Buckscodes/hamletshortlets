/* ==========================================================================
   HAMLET · Partner Desk — modal dialogs
   ========================================================================== */
'use strict';

const STAY_TYPES = ['Apartment', 'Studio', 'Duplex', 'Bungalow', 'Terrace', 'Penthouse'];

function modalHead(opts) {
  return `<div class="modal-head">
    <div class="modal-mark">${icon(opts.icon, 20)}</div>
    <div class="modal-head-copy">
      <h2 class="modal-title" id="${opts.id}">${esc(opts.title)}</h2>
      <p class="modal-sub">${esc(opts.sub)}</p>
    </div>
    <button class="modal-close" type="button" data-action="close-modal" aria-label="Close dialog">${icon('x', 18)}</button>
  </div>`;
}

function openResetModal() {
  openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title">
    ${modalHead({ id: 'reset-modal-title', icon: 'refresh', title: 'Reset the demo?', sub: "This clears your saved prototype data on this device and restores the original Abdul-Rasheed desk — one live Akoka stay, no drafts, no shares, payout not connected." })}
    <div class="modal-foot">
      <span class="modal-note">This only affects this browser. Your real HAMLET account is not touched.</span>
      <button class="btn btn-ghost" type="button" data-action="close-modal" data-autofocus>Keep my desk</button>
      <button class="btn btn-danger" type="button" data-action="reset-confirm-yes">${icon('refresh', 15)} Reset desk</button>
    </div>
  </div>`);
}

function openDeleteListingModal(id) {
  const l = listingById(id);
  if (!l || l.status === 'live') return;
  openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
    ${modalHead({ id: 'delete-modal-title', icon: 'trash', title: 'Delete this draft?', sub: `“${l.title}” will be removed from your desk. This can't be undone.` })}
    <div class="modal-foot">
      <span class="modal-note">Only drafts and unapproved submissions can be deleted here.</span>
      <button class="btn btn-ghost" type="button" data-action="close-modal" data-autofocus>Cancel</button>
      <button class="btn btn-danger" type="button" data-action="listing-delete-yes" data-id="${esc(l.id)}">${icon('trash', 15)} Delete draft</button>
    </div>
  </div>`);
}

function openListingModal(id) {
  const editing = !!id;
  const l = editing ? listingById(id) : null;
  if (editing && !l) { toast('That listing could not be found.', 'bad'); return; }
  const isLive = l && l.status === 'live';
  const isReview = l && l.status === 'review';
  const type = l ? l.type : 'Apartment';
  const types = STAY_TYPES.includes(type) ? STAY_TYPES : [type, ...STAY_TYPES];
  const typeOptions = types.map(t => `<option value="${esc(t)}" ${t === type ? 'selected' : ''}>${esc(t)}</option>`).join('');

  const title = editing ? 'Edit listing' : 'Add a listing';
  let sub = "Start with the essentials. You can fine-tune photos and amenities once it's saved.";
  let note = "New listings start as drafts. Submit when you're ready for the HAMLET review team.";
  if (editing) {
    note = isLive
      ? 'This stay is live. Changes appear on HAMLET straight away in this prototype.'
      : isReview
        ? 'This listing is in review. Saving changes moves it back to draft so the team reviews the latest version.'
        : 'Saved as a draft until you submit it for review.';
    sub = isLive ? 'Update the details guests see on your live stay.' : 'Update the details, then save as a draft or submit for review.';
  }

  let buttons = '';
  if (isLive) {
    buttons = `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancel</button>
      <button class="btn btn-gold" type="submit" data-mode="live">${icon('check', 15)} Save changes</button>`;
  } else if (editing) {
    buttons = `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancel</button>
      <button class="btn btn-ghost" type="submit" data-mode="draft">Save changes</button>
      <button class="btn btn-gold" type="submit" data-mode="review">${icon('send', 15)} ${isReview ? 'Save &amp; resubmit' : 'Save &amp; submit'}</button>`;
  } else {
    buttons = `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancel</button>
      <button class="btn btn-ghost" type="submit" data-mode="draft">Save draft</button>
      <button class="btn btn-gold" type="submit" data-mode="review">${icon('send', 15)} Save &amp; submit</button>`;
  }

  openModal(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="listing-modal-title">
    ${modalHead({ id: 'listing-modal-title', icon: editing ? 'edit' : 'plus', title, sub })}
    <form id="listing-form" data-mode="${editing ? 'edit' : 'add'}" data-id="${l ? esc(l.id) : ''}" novalidate autocomplete="off">
      <div class="form-grid">
        <div class="field span-2" data-field="title">
          <label for="ls-title">Stay name</label>
          <input class="input" id="ls-title" name="title" type="text" maxlength="80" value="${esc(l ? l.title : '')}" placeholder="e.g. Sunlit 2-bed in Lekki Phase 1" data-autofocus required>
          <span class="field-error">Give your stay a name.</span>
        </div>
        <div class="field" data-field="area">
          <label for="ls-area">Neighbourhood</label>
          <input class="input" id="ls-area" name="area" type="text" maxlength="70" value="${esc(l ? l.area : '')}" placeholder="e.g. Lekki Phase 1, Lagos" required>
          <span class="field-error">Add the neighbourhood guests will see.</span>
        </div>
        <div class="field" data-field="type">
          <label for="ls-type">Property type</label>
          <select class="input" id="ls-type" name="type">${typeOptions}</select>
          <span class="field-error">Choose a property type.</span>
        </div>
        <div class="field" data-field="beds">
          <label for="ls-beds">Bedrooms</label>
          <input class="input" id="ls-beds" name="beds" type="number" min="0" max="20" step="1" value="${l ? Number(l.beds) || 0 : 1}" required>
          <span class="field-error">Use 0 for a studio, or 1–20 bedrooms.</span>
        </div>
        <div class="field" data-field="baths">
          <label for="ls-baths">Bathrooms</label>
          <input class="input" id="ls-baths" name="baths" type="number" min="0" max="20" step="1" value="${l ? Number(l.baths) || 1 : 1}" required>
          <span class="field-error">Enter between 0 and 20 bathrooms.</span>
        </div>
        <div class="field" data-field="guests">
          <label for="ls-guests">Max guests</label>
          <input class="input" id="ls-guests" name="guests" type="number" min="1" max="50" step="1" value="${l ? Number(l.guests) || 2 : 2}" required>
          <span class="field-error">Guests must be between 1 and 50.</span>
        </div>
        <div class="field" data-field="price">
          <label for="ls-price">Nightly rate (₦)</label>
          <input class="input" id="ls-price" name="price" type="number" min="1000" step="500" value="${l ? Number(l.price) || '' : ''}" placeholder="e.g. 48000" required>
          <span class="field-error">Set a nightly rate of at least ₦1,000.</span>
        </div>
        <div class="field span-2" data-field="deposit">
          <label for="ls-deposit">Caution deposit (₦) <span style="color:var(--muted-2);font-weight:500">(optional)</span></label>
          <input class="input" id="ls-deposit" name="deposit" type="number" min="0" step="500" value="${l && Number(l.deposit) > 0 ? Number(l.deposit) : ''}" placeholder="e.g. 50000">
          <span class="field-hint">Refundable and held separately from the nightly rate. Leave blank for no deposit.</span>
          <span class="field-error">Deposit can't be negative.</span>
        </div>
      </div>
      <div class="modal-foot">
        <span class="modal-note">${esc(note)}</span>
        ${buttons}
      </div>
    </form>
  </div>`);
}

function inviteLink() {
  const code = state.partner.referralCode || 'HAM-AR7K2';
  return `https://hamlet.rest/partners?ref=${encodeURIComponent(code)}`;
}

function inviteMessage(name) {
  const first = String(name || '').trim().split(/\s+/)[0];
  const greeting = first ? `Hi ${first},` : 'Hi there,';
  const code = state.partner.referralCode || 'HAM-AR7K2';
  return `${greeting}\n\nI list my stay on HAMLET — it handles the listing, guest enquiries and payouts in one calm place. If you know a stay worth sharing (or want to list one), join me as a partner with my code ${code}:\n${inviteLink()}`;
}

function openInviteModal() {
  openModal(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="invite-modal-title">
    ${modalHead({ id: 'invite-modal-title', icon: 'users', title: 'Invite an owner or agent', sub: "Bring a stay or a partner into your HAMLET network. We'll log the invite so you can track it in your pipeline." })}
    <div class="field">
      <label for="invite-name">Who are you inviting? <span style="color:var(--muted-2);font-weight:500">(optional)</span></label>
      <input class="input" id="invite-name" type="text" maxlength="50" placeholder="e.g. Ada — owner in Lekki" data-autofocus>
      <span class="field-hint">Add a name to personalise the message and label them in your pipeline.</span>
    </div>
    <div class="field" style="margin-top:14px">
      <span class="field-label">Your invite message</span>
      <textarea class="studio-textarea" id="invite-message" readonly style="min-height:150px;font-size:12.8px" aria-label="Invite message preview">${esc(inviteMessage(''))}</textarea>
    </div>
    <div class="tracked-link" style="margin-top:12px">
      <div class="tracked-link-copy">
        <div class="tracked-link-label">Invite link</div>
        <div class="tracked-link-url">${esc(inviteLink())}</div>
      </div>
      <button class="icon-btn" type="button" data-action="invite-copy-link" aria-label="Copy invite link" title="Copy invite link">${icon('copy', 15)}</button>
      <a class="icon-btn" href="${esc(inviteLink())}" target="_blank" rel="noopener noreferrer" aria-label="Open invite link" title="Open invite link">${icon('external', 15)}</a>
    </div>
    <div class="modal-foot">
      <span class="modal-note">Copy or send the invite and it's logged as “Invited” in your pipeline.</span>
      <button class="btn btn-ghost" type="button" data-action="close-modal">Cancel</button>
      <button class="btn btn-ghost" type="button" data-action="deal-invite-copy">${icon('copy', 15)} Copy invite</button>
      <button class="btn btn-gold" type="button" data-action="deal-invite-whatsapp">${icon('whatsapp', 15)} Send on WhatsApp</button>
    </div>
  </div>`);
}
