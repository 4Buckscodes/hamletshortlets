/** Sub-area filter chips for a Lagos area page, built from the neighbourhood names on its listings. */

export interface SubareaChip {
  key: string;
  label: string;
  count: number;
}

const MIN_LISTINGS = 3;
const MAX_CHIPS = 8;

/** Places the catalogue spells in several ways that belong under one sub-area name. */
const SUBAREA_ALIASES: ReadonlyArray<{ match: RegExp; name: string }> = [
  { match: /maryland/i, name: 'Maryland' }, // "Mende Maryland", "Maryland Estate"... are all Maryland
  { match: /magodo/i, name: 'Magodo' }, // "Magodo Phase 2" etc. are all Magodo
  { match: /^lekki(\s+phase\s*[12])?$/i, name: 'Lekki' }, // "Lekki Phase 1" and "Lekki Phase 2" are Lekki
];

/** Single-spaced, with known alternative spellings folded into the one name people use. */
export function canonicalSubarea(name: string | null | undefined): string {
  const clean = (name ?? '').trim().replace(/\s+/g, ' ');
  return SUBAREA_ALIASES.find(alias => alias.match.test(clean))?.name ?? clean;
}

/** Lower-cased canonical name, so "Lekki phase 1" and "Lekki Phase 1" are one sub-area. */
export function subareaKey(name: string | null | undefined): string {
  return canonicalSubarea(name).toLowerCase();
}

/**
 * The busiest sub-areas, most listings first. A sub-area needs a few listings to earn a chip, and
 * a page with fewer than two such sub-areas gets none (a single chip would filter nothing).
 */
export function buildSubareaChips(names: ReadonlyArray<string | null | undefined>): SubareaChip[] {
  const counts = new Map<string, { count: number; labels: Map<string, number> }>();
  for (const raw of names) {
    const label = canonicalSubarea(raw);
    const key = subareaKey(label);
    if (!key) continue;
    const entry = counts.get(key) ?? { count: 0, labels: new Map<string, number>() };
    entry.count += 1;
    entry.labels.set(label, (entry.labels.get(label) ?? 0) + 1);
    counts.set(key, entry);
  }
  const chips = [...counts.entries()]
    .filter(([, entry]) => entry.count >= MIN_LISTINGS)
    .map(([key, entry]) => ({
      key,
      // The spelling most listings use.
      label: [...entry.labels.entries()].sort((a, b) => b[1] - a[1])[0]![0],
      count: entry.count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, MAX_CHIPS);
  return chips.length >= 2 ? chips : [];
}
