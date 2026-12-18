/** Search-input handling for the public listings lookup. */

export type Search = {
  state: string;
  city: string;
  listingId: string;
  neighborhood: string;
  bedrooms: number | undefined;
  page: number;
  limit: number;
};

const clean = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, 80) : fallback;

/** Letters, digits, spaces, apostrophes, hyphens and dots only: safe to place inside a filter. */
export function safeTerm(value: string): string {
  return value.replace(/[^\p{L}\p{N} '\-.]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Escapes the characters that act as wildcards in a LIKE pattern. */
export function likeEscape(value: string): string {
  return value.replace(/[\\%_]/g, match => `\\${match}`);
}

export function normalizeSearch(input: Record<string, unknown>): Search {
  const bedrooms = Number.isInteger(input.bedrooms) && Number(input.bedrooms) >= 0 && Number(input.bedrooms) <= 10
    ? Number(input.bedrooms)
    : undefined;
  const page = Number.isInteger(input.page) && Number(input.page) >= 1 && Number(input.page) <= 30
    ? Number(input.page)
    : 1;
  const limit = Number.isInteger(input.limit) && Number(input.limit) >= 1 && Number(input.limit) <= 100
    ? Number(input.limit)
    : 100;
  const state = clean(input.state);
  return {
    state,
    // A city search is only meaningful on its own (the provider's "city" is a neighbourhood).
    city: state ? '' : clean(input.city),
    listingId: clean(input.listing_id, ''),
    neighborhood: clean(input.neighborhood),
    bedrooms,
    page,
    limit,
  };
}

/** Places that share a tile with a nearby name (the Shomolu tile also covers Pedro, Palmgrove and Gbagada). */
const AREA_TERMS: Record<string, readonly string[]> = {
  shomolu: ['shomolu', 'somolu', 'onipanu', 'palmgrove', 'palm grove', 'pedro', 'bariga', 'gbagada', 'medina'],
  somolu: ['shomolu', 'somolu', 'onipanu', 'palmgrove', 'palm grove', 'pedro', 'bariga', 'gbagada', 'medina'],
};

/** The words to look for when a guest picks an area: the area itself plus any close neighbours. */
export function areaSearchTerms(area: string): string[] {
  const term = safeTerm(area);
  if (!term) return [];
  return [...(AREA_TERMS[term.toLowerCase()] ?? [term])];
}
