import { describe, expect, it } from 'vitest';
import { parseVoiceQuery, voiceChips, voiceSearchHref } from './voice-search';

describe('parseVoiceQuery', () => {
  it('reads a price ceiling in k', () => {
    expect(parseVoiceQuery('I need a shortlet below 100k').maxPrice).toBe(100_000);
    expect(parseVoiceQuery('shortlet under 100,000 naira').maxPrice).toBe(100_000);
  });
  it('reads area, bedrooms and ceiling together', () => {
    expect(parseVoiceQuery('I need a shortlet in um Ikoyi, 2 bedroom below 200,000')).toMatchObject({ area: 'Ikoyi', bedrooms: 2, maxPrice: 200_000 });
    expect(parseVoiceQuery('two bedroom in Lekki under 1.5 million')).toMatchObject({ area: 'Lekki Phase 1', bedrooms: 2, maxPrice: 1_500_000 });
  });
  it('understands Shomolu spellings', () => {
    expect(parseVoiceQuery('I need shortlet in Somolu').area).toBe('Shomolu');
  });
  it('handles ranges and floors', () => {
    expect(parseVoiceQuery('between 50k and 120k')).toMatchObject({ minPrice: 50_000, maxPrice: 120_000 });
    expect(parseVoiceQuery('above 80,000').minPrice).toBe(80_000);
  });
  it('reads guests and sets nothing for unrelated speech', () => {
    expect(parseVoiceQuery('apartment for 4 guests').guests).toBe(4);
    expect(parseVoiceQuery('hello there')).toEqual({ area: '', bedrooms: 0, minPrice: 0, maxPrice: 0, guests: 0 });
  });
  it('builds chips and a catalogue link', () => {
    const f = parseVoiceQuery('Ikoyi 2 bedroom below 200,000');
    expect(voiceChips(f).map(c => c.label)).toEqual(['Ikoyi', '2 bedrooms', 'under ₦200,000']);
    expect(voiceSearchHref(f)).toBe('/stays?area=Ikoyi&bedrooms=2&maxPrice=200000');
  });
});
