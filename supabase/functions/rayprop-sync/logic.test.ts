import { describe, expect, it } from 'vitest';
import { describeProviderFailure, listingsFromPayload, pageHasMore, providerMessage, toCacheRow } from './logic';

const NOW = '2026-12-05T06:00:00.000Z';
const lagos = (over: Record<string, unknown> = {}) => ({
  id: 'ABC123',
  title: 'Bright flat in Yaba',
  state: 'Lagos',
  city: 'Yaba',
  neighborhood: 'Sabo',
  bedrooms: 2.0,
  price_per_night: 5_000_000,
  host_phone: '0800-secret',
  ...over,
});

describe('toCacheRow', () => {
  it('stores a Lagos listing with only the public summary', () => {
    const row = toCacheRow(lagos(), 7, NOW);
    expect(row).toMatchObject({ provider: 'rayprop', listing_id: 'ABC123', position: 7, state: 'Lagos', city: 'Yaba', neighborhood: 'Sabo', bedrooms: 2, seen_at: NOW });
    expect(row?.summary.title).toBe('Bright flat in Yaba');
    expect(JSON.stringify(row)).not.toContain('secret');
    expect(row?.summary).not.toHaveProperty('host_phone');
  });

  it('removes hidden characters from stored text', () => {
    const row = toCacheRow(lagos({ title: 'Studio Apa​‌rtment', neighborhood: 'Sa﻿bo' }), 0, NOW);
    expect(row?.summary.title).toBe('Studio Apartment');
    expect(row?.neighborhood).toBe('Sabo');
  });

  it('skips listings outside Lagos, without an id, or that are not objects', () => {
    expect(toCacheRow(lagos({ state: 'FCT', city: 'Abuja' }), 0, NOW)).toBeNull();
    expect(toCacheRow(lagos({ state: 'Ogun' }), 0, NOW)).toBeNull();
    expect(toCacheRow(lagos({ state: undefined }), 0, NOW)).toBeNull();
    expect(toCacheRow(lagos({ id: undefined, unique_listing_id: undefined }), 0, NOW)).toBeNull();
    expect(toCacheRow(null, 0, NOW)).toBeNull();
    expect(toCacheRow('x', 0, NOW)).toBeNull();
  });

  it.each(['Lagos', 'lagos', 'LAGOS', 'Lagos State', 'lagos state', ' Lagos State. '])(
    'normalises provider state label %s and falls back to unique_listing_id',
    state => {
      const row = toCacheRow(lagos({ id: undefined, unique_listing_id: 'U9', state }), 0, NOW);
      expect(row?.listing_id).toBe('U9');
      expect(row?.state).toBe('Lagos');
    },
  );

  it('leaves bedrooms empty when the provider gives none', () => {
    expect(toCacheRow(lagos({ bedrooms: undefined }), 0, NOW)?.bedrooms).toBeNull();
  });
});

describe('page helpers', () => {
  it('reads "more pages" from the provider, or from a full page', () => {
    expect(pageHasMore({ meta: { hasMore: true } }, 3, 100)).toBe(true);
    expect(pageHasMore({ meta: { hasMore: false } }, 100, 100)).toBe(false);
    expect(pageHasMore({}, 100, 100)).toBe(true);
    expect(pageHasMore({}, 52, 100)).toBe(false);
    expect(pageHasMore(null, 0, 100)).toBe(false);
  });

  it('finds the listings array in either shape', () => {
    expect(listingsFromPayload({ data: [1] })).toEqual([1]);
    expect(listingsFromPayload({ listings: [2] })).toEqual([2]);
    expect(listingsFromPayload(null)).toEqual([]);
  });

  it('describes provider failures without leaking anything', () => {
    expect(describeProviderFailure(403)).toMatch(/refused.*403/);
    expect(describeProviderFailure(429)).toMatch(/rate-limited/);
    expect(describeProviderFailure(503)).toMatch(/server error/);
    expect(describeProviderFailure(404)).toBe('RayProp returned 404.');
  });
});

describe('providerMessage', () => {
  it('reads the provider message in the usual shapes and cleans it', () => {
    expect(providerMessage({ error: { message: 'Rate limit exceeded' } })).toBe('Rate limit exceeded');
    expect(providerMessage({ error: 'API key suspended' })).toBe('API key suspended');
    expect(providerMessage({ message: 'Forbidden\n\tfor this IP' })).toBe('Forbidden for this IP');
    expect(providerMessage({ message: 'x'.repeat(500) })).toHaveLength(160);
    expect(providerMessage(null)).toBe('');
    expect(providerMessage({ error: { code: 5 } })).toBe('');
  });

  it('adds the provider message to the failure description', () => {
    expect(describeProviderFailure(403, 'Rate limit exceeded')).toMatch(/refused.*Provider said: "Rate limit exceeded"/);
    expect(describeProviderFailure(403)).not.toMatch(/Provider said/);
  });
});
