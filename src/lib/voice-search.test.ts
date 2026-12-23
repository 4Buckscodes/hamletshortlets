import { describe, expect, it } from 'vitest';
import { parseVoiceQuery, voiceChips, voiceSearchHref, stayRequest } from './voice-search';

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
  it('understands Nigerian English phrasing', () => {
    expect(parseVoiceQuery('shortlet below one hundred thousand naira').maxPrice).toBe(100_000);
    expect(parseVoiceQuery('two bedroom in Chevron under two hundred and fifty thousand')).toMatchObject({ area: 'Lekki Phase 1', bedrooms: 2, maxPrice: 250_000 });
    expect(parseVoiceQuery('V.I. mini flat below 150 k')).toMatchObject({ area: 'Victoria Island', bedrooms: 1, maxPrice: 150_000 });
    expect(parseVoiceQuery('below N80,000 in Bariga').maxPrice).toBe(80_000);
    expect(parseVoiceQuery('under half a million').maxPrice).toBe(500_000);
    expect(parseVoiceQuery('under a million').maxPrice).toBe(1_000_000);
    expect(parseVoiceQuery('somewhere in Sangotedo for four people')).toMatchObject({ area: 'Ajah', guests: 4 });
  });
});

describe('stayRequest', () => {
  it('turns a request for a stay into a search', () => {
    expect(stayRequest('two bedroom in Lekki under 200k')).toEqual({ summary: 'Lekki Phase 1, 2 bedrooms, under ₦200,000', href: '/stays?area=Lekki+Phase+1&bedrooms=2&maxPrice=200000' });
    expect(stayRequest('I need a shortlet in Yaba')?.href).toBe('/stays?area=Yaba');
  });
  it('leaves questions to Horatio', () => {
    for (const question of [
      'Compare Lagos Mainland vs Island areas',
      'How do stay prices and caution deposits work?',
      'When do I pay for a booking?',
      'How do I list or partner on HAMLET?',
      'What currency are prices shown in?',
      'Tell me about Yaba',
      'Does the host reply within 2 hours?',
    ]) expect(stayRequest(question), question).toBeNull();
  });
});
