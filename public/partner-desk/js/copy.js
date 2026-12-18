/* ==========================================================================
   HAMLET · Partner Desk — Share & Studio copy engine
   ========================================================================== */
'use strict';

const CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp', hint: 'Message or status', icon: 'whatsapp' },
  { id: 'instagram', label: 'Instagram', hint: 'Story · 9:16', icon: 'instagram' },
  { id: 'x', label: 'X', hint: 'Post · 280 chars', icon: 'xSocial' },
  { id: 'flyer', label: 'Flyer & QR', hint: 'Print-ready A5', icon: 'qr' }
];

const TONES = [
  { id: 'warm', label: 'Warm' },
  { id: 'breezy', label: 'Breezy' },
  { id: 'local', label: 'Local' },
  { id: 'polished', label: 'Polished' }
];

function listingFacts(listing) {
  const areaShort = String(listing.area || 'Lagos').split('·')[0].split(',')[0].trim() || 'Lagos';
  const specs = [];
  if (Number(listing.beds) > 0) specs.push(plural(Number(listing.beds), 'bedroom', 'bedrooms'));
  if (Number(listing.baths) > 0) specs.push(plural(Number(listing.baths), 'bath', 'baths'));
  if (Number(listing.guests) > 0) specs.push(`sleeps ${listing.guests}`);
  const typeLower = String(listing.type || 'apartment').toLowerCase();
  const stayWord = Number(listing.beds) > 0 ? `${listing.beds}-bed ${typeLower}` : `studio ${typeLower}`;
  const titleShort = listing.title.length > 46 ? listing.title.slice(0, 44).trimEnd() + '…' : listing.title;
  return {
    area: listing.area,
    areaShort,
    title: listing.title,
    titleShort,
    specsLine: specs.join(' · '),
    stayWord,
    price: Number(listing.price) || 0,
    deposit: Number(listing.deposit) || 0,
    typeLower
  };
}

function fitX(body, link) {
  // Keep the tracked link intact: trim the message body, then place the link on its own line.
  let text = String(body || '').trim();
  const linkAt = link ? text.indexOf(link) : -1;
  if (linkAt >= 0) text = text.slice(0, linkAt).trim();
  text = text.replace(/\n{2,}/g, '\n').trim();
  if (!link) return text.length <= 280 ? text : `${text.slice(0, 279).trimEnd()}…`;
  const full = `${text}\n${link}`;
  if (full.length <= 280) return full;
  const tail = `… ${link}`;
  const room = Math.max(24, 280 - tail.length - 1);
  const cut = text.split('\n')[0].slice(0, room).trimEnd().replace(/[\s,;:—–-]+$/, '');
  return `${cut}…\n${link}`;
}

function buildStudioCopy(channel, listing, tone = state.studio.tone, includePrice = state.studio.includePrice) {
  const f = listingFacts(listing);
  const link = listingUrl(listing, channel);
  const priced = includePrice && f.price > 0;
  const perNight = priced ? `${naira(f.price)} per night` : '';
  const perNightShort = priced ? `${naira(f.price)}/night` : '';
  const fromNight = priced ? `From ${naira(f.price)} / night` : '';
  const depositBit = priced && f.deposit > 0 ? ` · ${naira(f.deposit)} refundable caution deposit` : '';

  if (channel === 'whatsapp') {
    if (tone === 'breezy') {
      return `Lagos plans? Say less. ✨\n\n${f.title} — ${f.area}\n${f.specsLine}${perNight ? ` · ${perNight}` : ''}\n\nBook it on HAMLET: ${link}`;
    }
    if (tone === 'local') {
      return `My people, if you're looking for a clean, quiet spot in ${f.areaShort}…\n\n${f.title}\n${f.specsLine}${perNight ? ` · ${perNight}` : ''}${depositBit}\n\nCheck dates and book here: ${link}\n\nTell me your dates and I'll help you confirm.`;
    }
    if (tone === 'polished') {
      return `A quieter way to stay in Lagos.\n\n${f.title} · ${f.area}\n${f.specsLine}${perNight ? `\n${perNight}${depositBit}` : ''}\n\nReserve directly on HAMLET: ${link}`;
    }
    return `Okay, found the one for your Lagos stay. 🤍\n\n${f.title}\n${f.area}\n${f.specsLine}${perNight ? `\n${perNight}${depositBit}` : ''}\n\nLive and bookable on HAMLET:\n${link}\n\nWant me to check dates for you?`;
  }

  if (channel === 'x') {
    const commercial = includePrice && f.price > 0 ? `${perNightShort}, sleeps ${listing.guests || 2}.` : `Sleeps ${listing.guests || 2}.`;
    let body;
    if (tone === 'breezy') body = `Weekend in Lagos? Sorted. ${f.stayWord} in ${f.areaShort} — ${commercial}`;
    else if (tone === 'local') body = `If you know, you know: ${f.areaShort} hits different. ${f.stayWord} on @hamletrest. ${commercial}`;
    else if (tone === 'polished') body = `A quieter Lagos stay: ${f.stayWord} in ${f.areaShort}. ${commercial} Reserve on @hamletrest.`;
    else body = `Lagos, this one's for you. A calm ${f.stayWord} in ${f.areaShort}, live now on @hamletrest. ${commercial}`;
    return fitX(body, link);
  }

  if (channel === 'instagram') {
    let headline;
    if (tone === 'breezy') headline = `${f.areaShort} weekend? Say less.`;
    else if (tone === 'local') headline = `Your sign to book that ${f.areaShort} stay.`;
    else if (tone === 'polished') headline = 'A quieter Lagos stay.';
    else headline = `Stay a little longer in ${f.areaShort}.`;
    const detail = [f.specsLine, priced ? fromNight : ''].filter(Boolean).join(' · ');
    const tail = tone === 'breezy'
      ? 'Tap through to book on HAMLET.'
      : tone === 'local' ? "Link's right here — see you in Lagos." : tone === 'polished' ? 'Reserve on HAMLET.' : 'Book on HAMLET — tap the link sticker.';
    return `${headline}\n${f.title}\n${detail}\n${tail}\n${link}`;
  }

  // flyer caption
  const priceLine = priced ? ` · ${perNight}` : '';
  if (tone === 'breezy') return `Lagos weekend, sorted. ✨\n\n${f.title} · ${f.area}\n${f.specsLine}${priceLine}\n\nBook: ${link}`;
  if (tone === 'local') return `Clean, calm and close to everything in ${f.areaShort}. 🙌\n\n${f.title}\n${f.specsLine}${priceLine}\n\nBook on HAMLET: ${link}`;
  if (tone === 'polished') return `A quieter way to stay in Lagos.\n\n${f.title} · ${f.area}\n${f.specsLine}${priceLine}\n\nReserve on HAMLET: ${link}`;
  return `Found your next Lagos stay. 🤍\n\n${f.title} — ${f.area}\n${f.specsLine}${priceLine}\n\nBook on HAMLET: ${link}`;
}

function currentStudioCopy(listing, channel = state.studio.channel) {
  const draft = state.studio.drafts[channel];
  if (typeof draft === 'string') return draft;
  return buildStudioCopy(channel, listing);
}

function charLimitFor(channel) {
  return channel === 'x' ? 280 : 0;
}
