import { LAGOS_AREAS } from './areas';

export type VoiceFilters = {
  area: string;
  bedrooms: number;
  minPrice: number;
  maxPrice: number;
  guests: number;
};

export type VoiceChip = { key: keyof VoiceFilters; label: string };

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/** Spoken or misspelt names mapped to an area the search already understands. */
const AREA_ALIASES: Array<[RegExp, string]> = [
  [/\bshomolu\b|\bsomolu\b|\bshomolo\b/, 'Shomolu'],
  [/\bvictoria island\b|\bv\.?i\.?\b/, 'Victoria Island'],
  [/\bikoyi\b|\bikoy\b/, 'Ikoyi'],
  [/\blekki phase (?:1|one)\b|\blekki\b/, 'Lekki Phase 1'],
  [/\bikate\b/, 'Ikate'],
  [/\boniru\b/, 'Oniru'],
  [/\bbanana island\b/, 'Banana Island'],
  [/\bajah\b/, 'Ajah'],
  [/\byaba\b|\bakoka\b|\bsabo\b/, 'Yaba'],
  [/\bsurulere\b/, 'Surulere'],
  [/\bikeja gra\b|\bikeja\b/, 'Ikeja GRA'],
  [/\bgbagada\b/, 'Gbagada'],
  [/\bmaryland\b/, 'Maryland'],
  [/\bilupeju\b/, 'Ilupeju'],
  [/\bebute metta\b/, 'Ebute Metta'],
  [/\bogudu\b/, 'Ogudu'],
  [/\bmagodo\b/, 'Magodo'],
  [/\blagos mainland\b|\bmainland\b/, 'Lagos Mainland'],
];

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
  const text = ` ${input.toLowerCase().replace(/\bnaira\b/g, '').replace(/[.]$/g, '')} `
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?=[\s-]*(?:bed|bedroom|guest|people|person))/g, (w) => String(NUMBER_WORDS[w]));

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
