/* ==========================================================================
   HAMLET · Partner Desk — QR, flyer and studio previews
   ========================================================================== */
'use strict';

const photoOf = listing => (listing && listing.photo) || IMG.hero;

function qrSvg(text, dark = '#0e1f3b', light = '#ffffff') {
  try {
    if (typeof qrcode !== 'function') throw new Error('QR library missing');
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 2;
    const total = n + quiet * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (!qr.isDark(r, c)) { c++; continue; }
        const start = c;
        while (c < n && qr.isDark(r, c)) c++;
        const run = c - start;
        d += `M${start + quiet} ${r + quiet}h${run}v1h-${run}z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR code to book this stay"><rect width="${total}" height="${total}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
  } catch (err) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#fff"/><text x="12" y="13" text-anchor="middle" font-size="4" fill="#0e1f3b">QR unavailable</text></svg>';
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* fall through to legacy copy */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-2000px';
    ta.style.left = '-2000px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

function downloadQr(text, filename = 'hamlet-stay-qr.svg') {
  const svg = qrSvg(text, '#0e1f3b', '#ffffff');
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}

function flyerHtml(listing) {
  const f = listingFacts(listing);
  return `<div class="flyer" role="img" aria-label="Flyer preview for ${esc(listing.title)}">
    <div class="flyer-media">
      <img src="${esc(photoOf(listing))}" alt="">
      <div class="flyer-brand">${markSvg('', '#fbf7ee', '#d4b268', 18)}<span>HAMLET</span></div>
      <div class="flyer-verified">${icon('shield', 11)} Verified stay</div>
      <div class="flyer-loc">${icon('mapPin', 11)} ${esc(listing.area)}</div>
    </div>
    <div class="flyer-body">
      <div class="flyer-kicker">Stay with HAMLET</div>
      <div class="flyer-title">${esc(listing.title)}</div>
      <div class="flyer-meta">${esc(f.specsLine)}</div>
      <div class="flyer-rule"></div>
      <div class="flyer-foot">
        <div>
          <div class="flyer-price"><strong>${naira(f.price)}</strong><span>per night</span></div>
          <div class="flyer-cta"><strong>Scan to book your stay</strong><span>hamlet.rest · Shortlet apartment</span></div>
        </div>
        <div class="flyer-qr">${qrSvg(listingUrl(listing, 'flyer'))}</div>
      </div>
    </div>
  </div>`;
}

function printFlyer(listing) {
  const root = $('#print-root');
  if (!root || !listing) return;
  root.innerHTML = `<div class="print-flyer">${flyerHtml(listing)}</div>`;
  setTimeout(() => window.print(), 80);
}

function renderStudioPreview(channel, listing, copy) {
  const f = listingFacts(listing);
  if (channel === 'whatsapp') {
    return `<div class="wa-phone" role="img" aria-label="WhatsApp message preview">
      <div class="wa-head">
        <div class="wa-avatar">${esc(initials(state.partner.name))}</div>
        <div><strong>${esc(state.partner.name)}</strong><span>online · usually replies fast</span></div>
        <div class="wa-dots">···</div>
      </div>
      <div class="wa-body">
        <div class="wa-bubble">
          <div class="wa-text">${esc(copy)}</div>
          <div class="wa-linkcard">
            <img src="${esc(photoOf(listing))}" alt="">
            <div class="wa-linkcard-body">
              <strong>${esc(listing.title)}</strong>
              <span>${naira(f.price)} / night · ${esc(f.areaShort)}</span>
            </div>
          </div>
          <div class="wa-time">now <span aria-hidden="true">✓✓</span></div>
        </div>
      </div>
    </div>`;
  }

  if (channel === 'x') {
    const handle = slugify(state.partner.name).replace(/-/g, '') || 'partner';
    return `<div class="x-card" role="img" aria-label="X post preview">
      <div class="x-head">
        <div class="avatar">${esc(initials(state.partner.name))}</div>
        <div class="x-who"><strong>${esc(state.partner.name)}</strong><span>@${esc(handle)} · now</span></div>
        <div class="x-mark">𝕏</div>
      </div>
      <div class="x-text">${esc(copy)}</div>
      <div class="x-link">
        <img src="${esc(photoOf(listing))}" alt="">
        <div class="x-link-body">
          <span>HAMLET.REST</span>
          <strong>${esc(listing.title)}</strong>
          <small>${naira(f.price)} / night · ${esc(f.areaShort)}</small>
        </div>
      </div>
      <div class="x-foot">
        <span>${icon('message', 13)} Reply</span>
        <span>${icon('share', 13)} Repost</span>
        <span>${icon('heart', 13)} Like</span>
        <span>${icon('eye', 13)} ${viewsTotal('30D')} views</span>
      </div>
    </div>`;
  }

  if (channel === 'instagram') {
    const lines = copy.split('\n').filter((line, i, arr) => line.trim() || i < arr.length - 1);
    const headline = (lines[0] || listing.title).trim();
    const rest = lines.slice(1).join('\n').trim();
    return `<div class="story-frame" role="img" aria-label="Instagram Story preview">
      <img src="${esc(photoOf(listing))}" alt="">
      <div class="story-shade"></div>
      <div class="story-bars"><span></span><span></span><span></span></div>
      <div class="story-head">
        <div class="avatar">${esc(initials(state.partner.name))}</div>
        <strong>${esc(state.partner.name)}</strong>
        <small>now</small>
      </div>
      <div class="story-brand">HAMLET</div>
      <div class="story-copy">
        <h4>${esc(headline)}</h4>
        <p>${esc(rest)}</p>
      </div>
      <div class="story-link">${icon('link', 13)}<span>View stay · hamlet.rest</span>${icon('arrowUpRight', 13)}</div>
    </div>`;
  }

  return flyerHtml(listing);
}
