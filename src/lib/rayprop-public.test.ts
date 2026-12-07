import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRayPropPublicListings } from './rayprop-public';

const listing = (id: string, state: string, city = 'Ikeja') => ({ id, title: `Stay ${id}`, state, city, listing_images: [{ image_url: 'https://img.test/a.jpg' }] });

describe('getRayPropPublicListings', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const reply = (data: unknown[]) =>
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true, environment: 'sandbox', data }) });
  const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string);

  it('searches by state (not a city called "Lagos") by default', async () => {
    reply([listing('a', 'Lagos')]);
    await getRayPropPublicListings();
    expect(sentBody()).toEqual({ state: 'Lagos' });
    fetchMock.mockClear();
    reply([]);
    await getRayPropPublicListings({ state: 'Lagos' });
    expect(sentBody()).toEqual({ state: 'Lagos' });
  });

  it('uses a specific city for area pages', async () => {
    reply([listing('a', 'Lagos', 'Yaba')]);
    await getRayPropPublicListings({ city: 'Yaba' });
    expect(sentBody()).toEqual({ city: 'Yaba' });
  });

  it("translates HAMLET area names to RayProp's city names", async () => {
    reply([]);
    await getRayPropPublicListings({ city: 'Lekki Phase 1' });
    expect(sentBody()).toEqual({ city: 'Lekki' });
  });

  it('keeps only Lagos stays and at most 12', async () => {
    reply([
      ...Array.from({ length: 15 }, (_, i) => listing(`l${i}`, i % 2 ? ' lagos ' : 'Lagos')),
      listing('abuja', 'FCT', 'Abuja'),
    ]);
    const stays = await getRayPropPublicListings();
    expect(stays).toHaveLength(12);
    expect(stays.every(stay => (stay.state || '').trim().toLowerCase() === 'lagos')).toBe(true);
  });

  it('returns nothing, never throws, when the catalogue fails or is not the sandbox feed', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    await expect(getRayPropPublicListings()).resolves.toEqual([]);
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(getRayPropPublicListings()).resolves.toEqual([]);
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true, environment: 'live', data: [listing('a', 'Lagos')] }) });
    await expect(getRayPropPublicListings()).resolves.toEqual([]);
  });

  it('leaves out listings that have no photo', async () => {
    reply([listing('1', 'Lagos'), { ...listing('2', 'Lagos'), listing_images: [] }, { id: '3', title: 'No images', state: 'Lagos', city: 'Ikeja' }]);
    const result = await getRayPropPublicListings({ state: 'Lagos' });
    expect(result.map(item => item.id)).toEqual(['1']);
  });
});
