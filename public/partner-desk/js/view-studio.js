/* ==========================================================================
   HAMLET · Partner Desk — Share & Studio view
   ========================================================================== */
'use strict';

function studioCountLabel(channel, copy) {
  if (channel === 'x') return `${copy.length} / 280`;
  const words = copy.trim() ? copy.trim().split(/\s+/).filter(Boolean).length : 0;
  return `${plural(words, 'word', 'words')} · ${copy.length} characters`;
}

function studioView() {
  const listing = liveListing() || state.listings[0];
  const header = `
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">Share &amp; Studio</div>
        <h1 class="hero-title">One stay. <em>Everywhere it belongs.</em></h1>
        <p class="hero-sub">Pick a channel, set the tone, make it yours. Every link carries tracking, so the shares you send show up in Performance.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-ghost" type="button" data-action="copy-link">${icon('link', 16)} Copy live link</button>
        <a class="btn btn-gold" href="${listing ? esc(listing.url || LINKS.listing) : LINKS.listing}" target="_blank" rel="noopener noreferrer">${icon('external', 16)} View live stay</a>
      </div>
    </header>`;

  if (!listing) {
    return `<div class="page">${header}
      <section class="card empty" style="margin-top:26px">
        <div class="empty-icon">${icon('home', 28)}</div>
        <h2 class="empty-title">Add a stay to start sharing</h2>
        <p class="empty-text">Share &amp; Studio writes its messages from your live listing. Add a stay and get it live first.</p>
        <div class="empty-actions"><button class="btn btn-gold" type="button" data-action="add-listing">${icon('plus', 16)} Add a listing</button></div>
      </section>
    </div>`;
  }

  const ch = CHANNELS.some(c => c.id === state.studio.channel) ? state.studio.channel : 'whatsapp';
  const channel = CHANNELS.find(c => c.id === ch);
  const tone = TONES.some(t => t.id === state.studio.tone) ? state.studio.tone : 'warm';
  const copy = currentStudioCopy(listing, ch);
  const tracked = listingUrl(listing, ch);
  const limit = charLimitFor(ch);
  const over = limit > 0 && copy.length > limit;

  const channelButtons = CHANNELS.map(c => `<button class="channel-btn ${c.id === ch ? 'is-active' : ''}" type="button" data-action="studio-channel" data-channel="${c.id}" aria-pressed="${c.id === ch}">
      <span class="ch-ic">${icon(c.icon, 16)}</span>
      <strong>${esc(c.label)}</strong>
      <span>${esc(c.hint)}</span>
    </button>`).join('');

  const toneButtons = TONES.map(t => `<button class="tone-chip ${t.id === tone ? 'is-active' : ''}" type="button" data-action="studio-tone" data-tone="${t.id}" aria-pressed="${t.id === tone}">${esc(t.label)}</button>`).join('');

  const copyLabel = ch === 'whatsapp' ? 'Copy message' : ch === 'x' ? 'Copy post' : 'Copy caption';
  let actions = '';
  if (ch === 'x') {
    actions = `<button class="btn btn-gold" type="button" data-action="studio-open" data-channel="x">${icon('xSocial', 15)} Open X composer</button>
      <button class="btn btn-ghost" type="button" data-action="studio-copy" data-channel="x">${icon('copy', 15)} ${copyLabel}</button>
      <button class="btn btn-quiet btn-sm" type="button" data-action="studio-reset">${icon('refresh', 14)} Reset</button>`;
  } else if (ch === 'whatsapp') {
    actions = `<button class="btn btn-gold" type="button" data-action="studio-copy" data-channel="whatsapp">${icon('copy', 15)} ${copyLabel}</button>
      <button class="btn btn-ghost" type="button" data-action="studio-open" data-channel="whatsapp">${icon('whatsapp', 15)} Open WhatsApp</button>
      <button class="btn btn-quiet btn-sm" type="button" data-action="studio-reset">${icon('refresh', 14)} Reset</button>`;
  } else if (ch === 'instagram') {
    actions = `<button class="btn btn-gold" type="button" data-action="studio-copy" data-channel="instagram">${icon('copy', 15)} ${copyLabel}</button>
      <button class="btn btn-ghost" type="button" data-action="studio-open" data-channel="instagram">${icon('instagram', 15)} Open Instagram</button>
      <button class="btn btn-quiet btn-sm" type="button" data-action="studio-reset">${icon('refresh', 14)} Reset</button>`;
  } else {
    actions = `<button class="btn btn-gold" type="button" data-action="studio-print">${icon('printer', 15)} Print flyer</button>
      <button class="btn btn-ghost" type="button" data-action="studio-copy" data-channel="flyer">${icon('copy', 15)} ${copyLabel}</button>
      <button class="btn btn-quiet btn-sm" type="button" data-action="studio-qr">${icon('download', 14)} QR</button>
      <button class="btn btn-quiet btn-sm" type="button" data-action="studio-reset">${icon('refresh', 14)} Reset</button>`;
  }

  const stageFoot = {
    whatsapp: ['<strong>WhatsApp</strong> · message preview', 'Link card included'],
    x: ['<strong>X</strong> · post preview', '280-character limit'],
    instagram: ['<strong>Instagram Story</strong> · 9:16 preview', 'Link sticker included'],
    flyer: ['<strong>Flyer &amp; QR</strong> · A5 portrait', 'QR opens your live stay']
  }[ch];

  return `<div class="page">
    ${header}
    <div class="studio-grid">
      <section class="card studio-panel" aria-label="Studio controls">
        <div class="studio-block">
          <div class="studio-step"><b>01</b> Choose where it's going</div>
          <div class="channel-grid" role="group" aria-label="Share channel">${channelButtons}</div>
        </div>

        <div class="studio-block">
          <div class="studio-step"><b>02</b> Pick a tone</div>
          <div class="tone-row" role="group" aria-label="Tone of voice">
            ${toneButtons}
            <span class="tone-hint">Switching tone refreshes the draft</span>
          </div>
        </div>

        <div class="studio-block">
          <div class="studio-step"><b>03</b> Make it yours</div>
          <textarea id="studio-copy" class="studio-textarea" data-channel="${ch}" spellcheck="true" aria-label="${esc(channel.label)} share copy">${esc(copy)}</textarea>
          <div class="copy-meta">
            <label class="check-inline"><input type="checkbox" data-action="studio-price" ${state.studio.includePrice ? 'checked' : ''}> Mention the nightly rate</label>
            <span class="char-count" id="studio-count" ${over ? 'style="color:var(--bad)"' : ''}>${esc(studioCountLabel(ch, copy))}</span>
          </div>
        </div>

        <div class="studio-block">
          <div class="studio-step"><b>04</b> Share your tracked link</div>
          <div class="tracked-link">
            <div class="tracked-link-copy">
              <div class="tracked-link-label">${esc(channel.label)} tracked link</div>
              <div class="tracked-link-url" title="${esc(tracked)}">${esc(tracked)}</div>
            </div>
            <button class="icon-btn" type="button" data-action="copy-tracked" aria-label="Copy tracked link" title="Copy tracked link">${icon('copy', 15)}</button>
            <a class="icon-btn" href="${esc(tracked)}" target="_blank" rel="noopener noreferrer" aria-label="Open tracked link" title="Open tracked link">${icon('external', 15)}</a>
          </div>
        </div>

        <div class="studio-actions">${actions}</div>
      </section>

      <section class="studio-stage" aria-label="Live preview">
        <div class="stage-meta">
          <span class="stage-chip">Live preview · ${esc(channel.label)}</span>
          <span class="stage-note">${icon('eye', 13)} Updates as you edit</span>
        </div>
        <div class="stage-inner" id="studio-preview">${renderStudioPreview(ch, listing, copy)}</div>
        <div class="stage-foot">
          <span>${stageFoot[0]}</span>
          <span>${stageFoot[1]}</span>
        </div>
      </section>
    </div>
  </div>`;
}

APP_VIEWS.studio = studioView;
