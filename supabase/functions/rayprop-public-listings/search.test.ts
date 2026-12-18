import { describe, expect, it } from 'vitest';
import { areaSearchTerms, likeEscape, normalizeSearch, safeTerm } from './search';

describe('normalizeSearch', () => {
  it('applies the same defaults and limits as before', () => {
    expect(normalizeSearch({})).toEqual({ state: '', city: '', listingId: '', neighborhood: '', bedrooms: undefined, page: 1, limit: 100 });
    expect(normalizeSearch({ state: ' Lagos ', neighborhood: 'Yaba<script>', bedrooms: 3, page: 2, limit: 20 })).toEqual({
      state: 'Lagos',
      city: '',
      listingId: '',
      neighborhood: 'Yabascript',
      bedrooms: 3,
      page: 2,
      limit: 20,
    });
  });

  it('supports exact provider listing lookup without exposing other filters', () => {
    expect(normalizeSearch({ listing_id: 'rayprop-listing-42', state: 'Lagos' })).toMatchObject({ listingId: 'rayprop-listing-42', state: 'Lagos' });
  });

  it('ignores out-of-range numbers and uses the city only without a state', () => {
    const s = normalizeSearch({ city: 'Yaba', bedrooms: 99, page: 99, limit: 500 });
    expect(s).toMatchObject({ city: 'Yaba', bedrooms: undefined, page: 1, limit: 100 });
    expect(normalizeSearch({ state: 'Lagos', city: 'Yaba' }).city).toBe('');
  });
});

describe('filter safety', () => {
  it('safeTerm keeps names and drops filter syntax', () => {
    expect(safeTerm("Lekki Phase 1")).toBe('Lekki Phase 1');
    // Commas, parentheses and percent signs are what could break out of a filter; they are removed.
    expect(safeTerm('Ajah, ilike.%x%),or(id.eq.1')).toBe('Ajah ilike.xorid.eq.1');
    expect(safeTerm("St. Mary's-Ikoyi")).toBe("St. Mary's-Ikoyi");
    expect(safeTerm('Ikeja (GRA)')).toBe('Ikeja GRA');
  });

  it('likeEscape neutralises wildcards', () => {
    expect(likeEscape('50%_off\\')).toBe('50\\%\\_off\\\\');
    expect(likeEscape('Yaba')).toBe('Yaba');
  });
});

describe('areaSearchTerms', () => {
  it('widens Shomolu to its neighbours and leaves other areas alone', () => {
    expect(areaSearchTerms('Shomolu')).toEqual(expect.arrayContaining(['shomolu', 'pedro', 'gbagada']));
    expect(areaSearchTerms('Yaba')).toEqual(['Yaba']);
    expect(areaSearchTerms('')).toEqual([]);
  });
});
