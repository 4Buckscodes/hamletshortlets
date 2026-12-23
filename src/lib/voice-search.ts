import { LAGOS_AREAS } from './areas';

export type VoiceFilters = {
  area: string;
  bedrooms: number;
  minPrice: number;
  maxPrice: number;
  guests: number;
};

export type VoiceChip = { key: keyof VoiceFilters; label: string };

/** Spoken or misspelt names mapped to an area the search already understands. */
const AREA_ALIASES: Array<[RegExp, string]> = [
  [/\bsho\s?mo\s?lu\b|\bsomolu\b|\bshomolo\b|\bsomolo\b|\bbariga\b|\bonipanu\b|\bpalm\s?grove\b|\bpedro\b|\bjibowu\b|\bfadeyi\b/, 'Shomolu'],
  [/\bvictoria island\b|\bvictoria\b|\bv\.?\s?i\b|\bvee eye\b|\bvgc\b|\bvictoria garden city\b/, 'Victoria Island'],
  [/\bikoyi\b|\bikoy\b|\bikoyee\b|\bi coy\b|\bi koi\b|\bi koyi\b|\bfalomo\b/, 'Ikoyi'],
  [/\blekki phase (?:1|one)\b|\blekki\b|\blekky\b|\bleki\b|\bchevron\b|\bosapa\b|\bagungi\b|\bikota\b|\bjakande\b|\blekki phase\b/, 'Lekki Phase 1'],
  [/\bikate\b/, 'Ikate'],
  [/\boniru\b/, 'Oniru'],
  [/\bbanana island\b/, 'Banana Island'],
  [/\bajah\b|\bajaa\b|\bsangotedo\b|\babraham adesanya\b|\bsangotedo\b/, 'Ajah'],
  [/\byaba\b|\bakoka\b|\bsabo\b/, 'Yaba'],
  [/\bsurulere\b|\bsurulera\b|\bsurulele\b|\bbode thomas\b|\baguda\b|\badeniran ogunsanya\b/, 'Surulere'],
  [/\bikeja gra\b|\bikeja\b|\bopebi\b|\ballen\b|\bgra\b|\bogba\b|\bomole\b|\bojodu\b/, 'Ikeja GRA'],
  [/\bgbagada\b/, 'Gbagada'],
  [/\bmaryland\b/, 'Maryland'],
  [/\bilupeju\b/, 'Ilupeju'],
  [/\bebute metta\b/, 'Ebute Metta'],
  [/\bogudu\b/, 'Ogudu'],
  [/\bmagodo\b/, 'Magodo'],
  [/\blagos mainland\b|\bmainland\b/, 'Lagos Mainland'],
];


const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1_000, million: 1_000_000 };

/** "two hundred thousand", "a million", "half a million", "one fifty" style speech turned into digits. */
function spokenNumbersToDigits(input: string): string {
  const words = input.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  const isNum = (w: string) => w in UNITS || w in SCALES;
  while (i < words.length) {
    const w = words[i].replace(/[-,]/g, ' ').trim();
    if (w === 'half' && words[i + 1] === 'a' && words[i + 2] === 'million') { out.push('500000'); i += 3; continue; }
    const afterDigits = /^[\d.,]+$/.test(out[out.length - 1] || '') && w in SCALES;
    const startsRun = !afterDigits && (isNum(w) || ((w === 'a' || w === 'an') && SCALES[words[i + 1]] !== undefined));
    if (!startsRun) { out.push(words[i]); i += 1; continue; }
    let total = 0;
    let current = 0;
    let consumed = 0;
    let j = i;
    while (j < words.length) {
      const t = words[j].replace(/[,]/g, '');
      const parts = t.split('-');
      let ok = true;
      for (const part of parts) {
        if (part in UNITS) current += UNITS[part];
        else if ((part === 'a' || part === 'an') && j === i && SCALES[words[j + 1]] !== undefined) current += 1;
        else if (part in SCALES) {
          if (SCALES[part] === 100) current = (current || 1) * 100;
          else { total += (current || 1) * SCALES[part]; current = 0; }
        } else { ok = false; break; }
      }
      if (!ok) break;
      j += 1;
      consumed = j - i;
      if (words[j] === 'and' && j + 1 < words.length && isNum(words[j + 1].split('-')[0])) j += 1;
    }
    if (consumed === 0) { out.push(words[i]); i += 1; continue; }
    out.push(String(total + current));
    i += consumed;
  }
  return out.join(' ');
}

const toNumber = (raw: string): number => {
  const text = raw.toLowerCase().replace(/[,₦\s]/g, '');
  const m = text.match(/^(\d+(?:\.\d+)?)(k|m|million|thousand)?$/);
  if (!m) return 0;
  const base = Number(m[1]);
  const unit = m[2];
  if (unit === 'k' || unit === 'thousand') return Math.round(base * 1_000);
  if (unit === 'm' || unit === 'million') return Math.round(base * 1_000_000);
  return Math.round(base);
};

const MONEY = String.raw`₦?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|million|thousand)?`;

function findMoney(text: string, lead: RegExp): number {
  const m = text.match(new RegExp(`(?:${lead.source})\\s*(?:of\\s*)?${MONEY}`));
  return m ? toNumber(`${m[1]}${m[2] || ''}`) : 0;
}

/** Turns a spoken or typed request into search filters. Only what was actually said is set. */
export function parseVoiceQuery(input: string): VoiceFilters {
  const cleaned = input
    .toLowerCase()
    .replace(/\bnaira\b/g, ' ')
    .replace(/(^|\s)(?:n|#|ngn)\s*(?=\d)/g, '$1')
    .replace(/\bmini[- ]?flat\b/g, '1 bedroom')
    .replace(/\bself[- ]?contain(?:ed)?\b/g, '1 bedroom')
    .replace(/(\d)\s+(k|m)\b/g, '$1$2')
    .replace(/[.]$/g, '');
  const text = ` ${spokenNumbersToDigits(cleaned)} `;

  let area = '';
  for (const [pattern, name] of AREA_ALIASES) {
    if (pattern.test(text)) { area = name; break; }
  }
  if (area && !(LAGOS_AREAS as readonly string[]).includes(area)) area = '';

  const bedMatch = text.match(/(\d{1,2})\s*[- ]?\s*(?:bed|bedroom|bedrooms|br)\b/);
  const bedrooms = bedMatch ? Math.min(10, Math.max(1, Number(bedMatch[1]))) : 0;

  const guestMatch = text.match(/(?:for|sleeps?)\s*(\d{1,2})\s*(?:guests?|people|persons?|adults?)/) || text.match(/(\d{1,2})\s*(?:guests?|people|persons?)\b/);
  const guests = guestMatch ? Math.min(50, Math.max(1, Number(guestMatch[1]))) : 0;

  let minPrice = 0;
  let maxPrice = 0;
  const between = text.match(new RegExp(`between\\s*${MONEY}\\s*(?:and|to)\\s*${MONEY}`));
  if (between) {
    const a = toNumber(`${between[1]}${between[2] || ''}`);
    const b = toNumber(`${between[3]}${between[4] || ''}`);
    minPrice = Math.min(a, b);
    maxPrice = Math.max(a, b);
  } else {
    maxPrice = findMoney(text, /below|under|less than|lower than|within|at most|not more than|up to|max(?:imum)?|budget(?: of)?|cheaper than/);
    minPrice = findMoney(text, /above|over|more than|at least|from|starting at|minimum/);
    if (!maxPrice && !minPrice) maxPrice = findMoney(text, /for/);
  }
  return { area, bedrooms, minPrice, maxPrice, guests };
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

export function voiceChips(f: VoiceFilters): VoiceChip[] {
  const chips: VoiceChip[] = [];
  if (f.area) chips.push({ key: 'area', label: f.area });
  if (f.bedrooms) chips.push({ key: 'bedrooms', label: `${f.bedrooms} ${f.bedrooms === 1 ? 'bedroom' : 'bedrooms'}` });
  if (f.guests) chips.push({ key: 'guests', label: `${f.guests} ${f.guests === 1 ? 'guest' : 'guests'}` });
  if (f.minPrice) chips.push({ key: 'minPrice', label: `from ${naira(f.minPrice)}` });
  if (f.maxPrice) chips.push({ key: 'maxPrice', label: `under ${naira(f.maxPrice)}` });
  return chips;
}

/** Query string for /stays using the parameters the catalogue already reads. */
export function voiceSearchHref(f: VoiceFilters): string {
  const qp = new URLSearchParams();
  if (f.area) qp.set('area', f.area);
  if (f.bedrooms) qp.set('bedrooms', String(f.bedrooms));
  if (f.guests > 1) qp.set('guests', String(f.guests));
  if (f.minPrice) qp.set('minPrice', String(f.minPrice));
  if (f.maxPrice) qp.set('maxPrice', String(f.maxPrice));
  const qs = qp.toString();
  return qs ? `/stays?${qs}` : '/stays';
}

/** A question to Horatio that is really a stay search, or null. Fee and policy questions stay questions. */
export function stayRequest(input: string): { summary: string; href: string } | null {
  if (/\b(fees?|caution|deposit|refund|cancel|commission|pay|payment|partner|owner|list)\b/i.test(input)) return null;
  const f = parseVoiceQuery(input);
  // "within 2 hours" is not a price.
  if (f.maxPrice < 1_000) f.maxPrice = 0;
  if (f.minPrice < 1_000) f.minPrice = 0;
  const wantsStay = /\b(stays?|short ?lets?|apartments?|flats?|house|place|rooms?|somewhere)\b/i.test(input) && !/\bcompare\b/i.test(input);
  if (!f.bedrooms && !f.maxPrice && !f.minPrice && !(wantsStay && (f.area || f.guests))) return null;
  return { summary: voiceChips(f).map(chip => chip.label).join(', '), href: voiceSearchHref(f) };
}
