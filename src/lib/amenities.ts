/**
 * One amenity list for every stay. Partners type amenities in their own words ("24 hours inverter
 * light") and outside listings use codes ("electricity_24/7"), so each filter matches both.
 */

type AmenityRule = { id: string; label: string; match: RegExp; not?: RegExp };

const RULES = [
  { id: 'pool', label: 'Swimming pool', match: /\bpool\b/, not: /pool table/ },
  { id: 'power247', label: '24/7 power', match: /(24 ?\/ ?7|24 ?(hours?|hrs?)).*(power|electric|light|supply)|(power|electric\w*|light|supply).*(24 ?\/ ?7|24 ?(hours?|hrs?))/, not: /up to/ },
  // A generator that only pumps water, or a solar fan, does not power the home.
  { id: 'backup', label: 'Backup power', match: /generator|inverter|solar|backup power|power backup/, not: /pump|\bfan\b|water heater/ },
  { id: 'gym', label: 'Gym', match: /\bgym\b|fitness/ },
  { id: 'gated', label: 'Gated security', match: /\bgated\b/ },
  { id: 'cameras', label: 'Security cameras', match: /camera|cctv/ },
  { id: 'games', label: 'Games', match: /\bps ?[45]\b|playstation|xbox|snooker|pool table|table tennis|air hockey|soccer board|\bgames?\b/ },
  { id: 'wifi', label: 'Wi-Fi', match: /\bwi ?fi\b/ },
  { id: 'aircon', label: 'Air conditioning', match: /air ?condition|\bac\b/ },
  { id: 'parking', label: 'Parking', match: /\bparking\b/ },
] as const satisfies readonly AmenityRule[];

export type AmenityId = (typeof RULES)[number]['id'];

export const AMENITY_FILTERS: ReadonlyArray<{ id: AmenityId; label: string }> = RULES.map(({ id, label }) => ({ id, label }));

const plain = (value: string) => value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

export function hasAmenity(amenities: readonly string[] | null | undefined, id: AmenityId): boolean {
  const rule: AmenityRule | undefined = RULES.find(item => item.id === id);
  if (!rule) return false;
  return (amenities ?? []).some(item => {
    const text = plain(String(item));
    return rule.match.test(text) && !rule.not?.test(text);
  });
}

/** True when the stay lists every chosen amenity. */
export function hasEveryAmenity(amenities: readonly string[] | null | undefined, wanted: readonly AmenityId[]): boolean {
  return wanted.every(id => hasAmenity(amenities, id));
}

export function amenityFilterLabel(id: AmenityId): string {
  return RULES.find(item => item.id === id)?.label ?? id;
}

/** Reads "pool,gym" from a link; unknown names are dropped and the order is fixed. */
export function parseAmenities(value: string | null | undefined): AmenityId[] {
  const asked = new Set((value ?? '').slice(0, 200).split(','));
  return RULES.filter(rule => asked.has(rule.id)).map(rule => rule.id);
}

const NAMES: Record<string, string> = {
  wifi: 'Wi-Fi', tv: 'TV', 'smart tv': 'Smart TV', dstv: 'DStv', ps5: 'PS5', 'electricity 24/7': '24/7 electricity',
  'up to 24hours power': 'Up to 24 hours of power', 'en suite bedrooms': 'En-suite bedrooms', 'bbq grill': 'BBQ grill',
  washer: 'Washing machine', youtube: 'YouTube', 'self checkin': 'Self check-in',
};

/** Turns a listing code such as "air_conditioning" into words; text a partner typed is left alone. */
export function amenityLabel(raw: string): string {
  const text = raw.replace(/_+/g, ' ').trim();
  const known = NAMES[text.toLowerCase()];
  if (known) return known;
  return raw.includes('_') || text === text.toLowerCase() ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
