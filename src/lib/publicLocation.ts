/**
 * One rule for every public surface: guests see the area before booking, never the street, building,
 * estate or gate. The exact address is shared in the Stay File once a booking is confirmed.
 *
 * Neighbourhoods are an allow-list. A name that is not recognised is replaced by the wider area, so a
 * new listing (HAMLET's own or a partner's) is safe by default. To show a new neighbourhood, add it here.
 */

const NEIGHBOURHOODS = [
  // Island and Lekki corridor
  'Lagos Island', 'Victoria Island', 'Ikoyi', 'Old Ikoyi', 'Banana Island', 'Obalende', 'Falomo', 'Marina', 'Eko Atlantic',
  'Lekki', 'Lekki Phase 1', 'Lekki Phase One', 'Lekki Phase 2', 'Lekki Phase 3', 'Oniru', 'Ikate', 'Ikate Elegushi',
  'Elegushi', 'Jakande', 'Osapa', 'Osapa London', 'Agungi', 'Igbo Efon', 'Ilasan', 'Ologolo', 'Ikota', 'Ikota GRA',
  'Chevron', 'Lafiaji', 'Ilaje', 'Ajah', 'Badore', 'Sangotedo', 'Abraham Adesanya', 'Ogombo', 'Awoyaya', 'Lakowe',
  'Ibeju-Lekki', 'Epe',
  // Mainland
  'Lagos Mainland', 'Yaba', 'Sabo', 'Akoka', 'Onike', 'Iwaya', 'Alagomeji', 'Abule Ijesha', 'Abule Oja', 'Tejuosho', 'Jibowu',
  'Fadeyi', 'Ebute Metta', 'Oyingbo', 'Surulere', 'Aguda', 'Ojuelegba', 'Iponri', 'Lawanson', 'Itire', 'Ijesha', 'Mushin',
  'Shomolu', 'Somolu', 'Bariga', 'Pedro', 'Onipanu', 'Palmgrove', 'Palm Grove', 'Gbagada', 'Ifako', 'Oworonshoki',
  'Ilupeju', 'Maryland', 'Mende', 'Anthony', 'Anthony Village', 'Ojota', 'Ketu', 'Ogudu', 'Ogudu GRA', 'Magodo', 'Magodo GRA',
  'Magodo Phase 1', 'Magodo Phase 2', 'Magodo GRA Phase 1', 'Magodo GRA Phase 2', 'Isheri', 'Berger', 'Ojodu', 'Omole',
  'Ikeja', 'Ikeja GRA', 'Opebi', 'Oregun', 'Alausa', 'Ogba', 'Agidingbi', 'Agege', 'Oshodi', 'Mafoluku', 'Isolo', 'Okota',
  // Ajao Estate and Satellite Town are districts with many streets, not single gated estates.
  'Ajao Estate', 'Satellite Town', 'Festac', 'Festac Town', 'Amuwo Odofin', 'Apapa', 'Egbeda', 'Ikotun', 'Igando', 'Ipaja', 'Ayobo',
  'Alimosho', 'Iyana Ipaja', 'Ikorodu', 'Badagry', 'Ojo',
] as const;

/** Streets and estates people name without saying "Street" or "Estate". */
const STREET_LEVEL_NAMES = [
  'keffi', 'glover', 'bourdillon', 'bourdilon', 'allen', 'adeniyi jones', 'adeola odeku', 'ogunala', 'ago palace', 'osolo',
  'orchid', 'admiralty', 'kusenla', 'awolowo road', 'bode thomas', 'adeniran ogunsanya', 'herbert macaulay',
  'parkview', 'dolphin', 'osborne', 'vgc', 'victoria garden city', 'happyland', 'lbs', 'oasis park', 'lekki gardens',
  'palm city', 'millenium estate', 'millennium estate', 'medina', 'infinity estate',
] as const;

const TYPE_WORD = /^(?:street|str|st|road|rd|avenue|ave|close|crescent|cres|drive|lane|way|boulevard|blvd|court|estate|gate|junction|roundabout|plaza|mall|towers?|terminal|bus-?stop)$/;

/** Words that come before "road", "estate"... without naming one ("gated estate", "on the way"). */
const NOT_A_NAME = new Set(
  ('a an the and or of on in at to by for from with through via use using near off along behind beside opposite no any all each every own our your this that '
    + 'its very so is are be private quiet gated secure secured serviced serene luxury main major access paved good tarred real estate '
    + 'power security free shopping close street road front back entrance pedestrian guest guests residential exclusive 24/7 24hr 24hrs '
    + 'bedroom bedrooms bed shortlet apartment studio duplex terrace penthouse').split(' '),
);

/** Words that may sit around an area name without pointing at a street. */
const FILLER = new Set(
  'lagos nigeria state island mainland vi gra phase 1 2 3 one two the a an heart centre center of in serene quiet secure safe calm environment area neighbourhood neighborhood city and'
    .split(' '),
);

const normalise = (value: string) =>
  value.toLowerCase().normalize('NFKD').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const KNOWN = [...new Set(NEIGHBOURHOODS.map(normalise))].sort((a, b) => b.length - a.length);
const LABEL = new Map(NEIGHBOURHOODS.map(name => [normalise(name), name]));

const asText = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

const bare = (word: string) => word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

/** Start and end word positions of each named street, estate or building in the text. */
function streetSpans(words: string[]): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  words.forEach((word, i) => {
    const type = bare(word);
    if (i === 0 || !TYPE_WORD.test(type)) return;
    if (type === 'close' && bare(words[i + 1] ?? '') === 'to') return;
    const isName = (at: number) => {
      const name = bare(words[at] ?? '');
      // A comma ends the name: "Yaba, Close" is not a street called Yaba.
      return Boolean(name) && !NOT_A_NAME.has(name) && !/[,;:)]$/.test(words[at]!) && !/^\d+$/.test(name);
    };
    if (!isName(i - 1)) return;
    if (type === 'estate' && bare(words[i - 1]!) === 'ajao') return;
    let start = i - 1;
    while (start > 0 && i - start < 3 && isName(start - 1)) start -= 1;
    if (start > 0 && /^\d+[a-z]?$/.test(bare(words[start - 1]!))) start -= 1;
    if (start > 0 && /^(?:no|plot|block|house|number)$/.test(bare(words[start - 1]!))) start -= 1;
    spans.push([start, i]);
  });
  return spans;
}

/** Takes out named streets, estates and buildings, leaving the rest of the sentence. */
function redact(text: string, replacement: string): string {
  const words = text.split(' ');
  for (const [start, end] of streetSpans(words).reverse()) {
    const punctuation = words[end]!.match(/[,.;:]+$/)?.[0] ?? '';
    words.splice(start, end - start + 1, ...(replacement || punctuation ? [`${replacement}${punctuation}`] : []));
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/** True when the text names a street, estate, gate, building or house number. */
export function hasStreetLevelText(value: unknown): boolean {
  const text = asText(value);
  if (!text) return false;
  if (streetSpans(text.split(' ')).length > 0) return true;
  const padded = ` ${normalise(text)} `;
  if (/ (?:plot|house|block) (?:no |number )?\d+[a-z]? /.test(padded)) return true;
  return STREET_LEVEL_NAMES.some(name => padded.includes(` ${name} `));
}

/** The recognised neighbourhoods named in a text, in the order they appear. */
function areasIn(value: unknown): string[] {
  let rest = ` ${redact(asText(value), ',').split(',').map(normalise).join(' , ')} `;
  // A street-level name can contain an area name ("Lekki Gardens"), but the wider area is still true.
  const found: Array<{ at: number; name: string }> = [];
  for (const name of KNOWN) {
    const at = rest.indexOf(` ${name} `);
    if (at < 0) continue;
    found.push({ at, name: LABEL.get(name)! });
    rest = rest.slice(0, at + 1) + '#'.repeat(name.length) + rest.slice(at + 1 + name.length);
  }
  return found.sort((a, b) => a.at - b.at).map(item => item.name);
}

/** The area guests may see: the neighbourhood when it is a recognised one, otherwise the wider area. */
export function publicAreaLabel(neighbourhood: unknown, widerArea?: unknown): string {
  const wider = asText(widerArea);
  // "Lekki Palm City" in Ajah: an estate can carry another area's name, so the recorded wider area wins.
  const estateName = hasStreetLevelText(neighbourhood) && !asText(neighbourhood).includes(',');
  return (estateName ? areasIn(wider)[0] : undefined) ?? areasIn(neighbourhood)[0] ?? areasIn(wider)[0] ?? (wider && !hasStreetLevelText(wider) && !/\d/.test(wider) ? wider : '');
}

function namesOnlyAreas(place: string): boolean {
  let rest = ` ${normalise(place)} `;
  for (const name of KNOWN) rest = rest.replaceAll(` ${name} `, '  ');
  return rest.split(' ').filter(Boolean).every(word => FILLER.has(word));
}

/** Keeps the listing's own title when it is area-level, otherwise rewrites it with the area. */
export function publicListingTitle(rawTitle: unknown, facts: { area?: string | null; bedrooms?: unknown } = {}): string {
  const title = asText(rawTitle);
  if (!title) return '';
  const area = facts.area || 'Lagos';

  const split = title.match(/^(.*?\S)\s*(?:\b(in|at|near|off|along|beside|behind|opposite)\s|@\s*)(.+)$/i);
  if (split && !hasStreetLevelText(split[1])) {
    const [, start, preposition, afterPlace] = split;
    // "(no kitchen)", "with pool" and similar describe the stay, so they are kept when they are safe.
    const [, place, tail] = afterPlace!.match(/^(.*?)(\s*\(.*|\s+(?:with|for)\s.*|\s*[|–—].*|\s+-\s.*)?$/i)!;
    if (/^(?:in|at)?$/i.test(preposition ?? '') && namesOnlyAreas(place!) && !hasStreetLevelText(tail)) return title;
    const safeTail = tail && !hasStreetLevelText(tail) && !/\b(?:near|off|beside|opposite|behind)\b/i.test(tail) ? tail.trim() : '';
    return [start, 'in', area, safeTail].filter(Boolean).join(' ');
  }
  if (!hasStreetLevelText(title)) return title;

  const bedrooms = Number(facts.bedrooms ?? NaN);
  const size = /\bstudio\b/i.test(title) || bedrooms === 0 ? 'Studio' : bedrooms > 0 ? `${Math.trunc(bedrooms)} Bedroom` : '';
  return [size, 'Shortlet in', area].filter(Boolean).join(' ');
}

const textList = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : value);

/** Free-text lists: an amenity that names a street is dropped; a house rule is kept without the name. */
function applyToFreeText(out: Record<string, unknown>) {
  const amenities = textList(out.amenities);
  if (Array.isArray(amenities)) out.amenities = amenities.filter(item => !streetSpans(item.split(' ')).length);
  const rules = textList(out.house_rules);
  if (Array.isArray(rules)) out.house_rules = rules.map(item => redact(item, 'the area'));
  if (typeof out.bed_setup === 'string') out.bed_setup = redact(out.bed_setup, 'the area');
}

/** Area-level copy of a HAMLET listing row. Only fields that are present are touched. */
export function toAreaLevelStay<T extends object>(row: T): T {
  const out = { ...row } as Record<string, unknown>;
  const addressAreas = areasIn(out.public_address);
  const area = publicAreaLabel(out.area) || addressAreas[0] || '';
  if ('area' in out) out.area = area || null;
  // Area filters still need the neighbourhoods an address mentions, so those stay; the street does not.
  if ('public_address' in out) out.public_address = addressAreas.join(', ') || null;
  if ('title' in out) out.title = publicListingTitle(out.title, { area, bedrooms: out.bedrooms });
  // Readable addresses are built from the title. Without one, links use the listing id, which always works.
  if (typeof out.slug === 'string' && hasStreetLevelText(out.slug.replaceAll('-', ' '))) out.slug = '';
  applyToFreeText(out);
  return out as T;
}

/** Area-level copy of a partner catalogue listing. */
export function toAreaLevelProviderListing<T extends object>(listing: T): T {
  const out = { ...listing } as Record<string, unknown>;
  const city = publicAreaLabel('', out.city);
  const area = publicAreaLabel(out.neighborhood, out.city);
  if ('neighborhood' in out) out.neighborhood = area || undefined;
  if ('city' in out) out.city = city || undefined;
  if ('title' in out) out.title = publicListingTitle(out.title, { area: area || asText(out.state), bedrooms: out.bedrooms }) || undefined;
  applyToFreeText(out);
  return out as T;
}
