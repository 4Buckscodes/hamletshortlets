import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRayPropAreaListings, getRayPropCityTotals, getRayPropPublicListings } from './rayprop-public';
import { LAGOS_AREA_GUIDES } from './lagosAreaGuides';

const photo = [{ image_url: 'https://example.com/a.jpg', is_primary: true }];
const stay = (id: string, city: string) => ({ id, city, state: 'Lagos', neighborhood: city, title: id, listing_images: photo });

function mockCatalogue(byCity: Record<string, { data: unknown[]; total: number }>) {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
  const calls: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const hit = byCity[body.city] ?? { data: [], total: 0 };
    return { ok: true, json: async () => ({ ok: true, environment: 'sandbox', data: hit.data, total_listings: hit.total }) };
  }));
  return calls;
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('partner stays for a Lagos guide', () => {
  it('asks for every city a guide covers and merges them without duplicates', async () => {
    const calls = mockCatalogue({
      Gbagada: { data: [stay('a', 'Gbagada'), stay('b', 'Gbagada')], total: 2 },
      Ilupeju: { data: [stay('b', 'Ilupeju'), stay('c', 'Ilupeju')], total: 2 },
    });
    const stays = await getRayPropAreaListings(['Gbagada', 'Ilupeju']);
    expect(calls.map(c => c.city).sort()).toEqual(['Gbagada', 'Ilupeju']);
    expect(stays.map(s => s.id)).toEqual(['a', 'b', 'c']);
  });

  it('leaves out stays without a photo and caps the list', async () => {
    mockCatalogue({ Yaba: { data: [stay('a', 'Yaba'), { ...stay('b', 'Yaba'), listing_images: [] }, stay('c', 'Yaba')], total: 3 } });
    expect((await getRayPropAreaListings(['Yaba'])).map(s => s.id)).toEqual(['a', 'c']);
    expect(await getRayPropAreaListings(['Yaba'], 1)).toHaveLength(1);
  });

  it('reads a busy city page by page until the catalogue has no more', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
    const pages: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      pages.push(body.page);
      const first = body.page === 1;
      return { ok: true, json: async () => ({ ok: true, environment: 'sandbox', has_more: first, total_listings: 3, data: first ? [stay('a', 'Ikeja'), stay('b', 'Ikeja')] : [stay('c', 'Ikeja')] }) };
    }));
    const stays = await getRayPropAreaListings(['Ikeja']);
    expect(pages).toEqual([1, 2]);
    expect(stays.map(s => s.id)).toEqual(['a', 'b', 'c']);
  });

  it('accepts live-mode catalogue responses for area inventory', async () => {
    const calls = mockCatalogue({});
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ ok: true, environment: 'live', data: [stay('live-a', 'Yaba')], total_listings: 1 }) };
    }));
    expect((await getRayPropAreaListings(['Yaba'])).map(item => item.id)).toEqual(['live-a']);
  });

  it('keeps homepage listings when RayProp labels the state as Lagos State', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, environment: 'live', data: [{ ...stay('state-label', 'Ikeja'), state: 'Lagos State' }] }),
    })));
    expect((await getRayPropPublicListings({ state: 'Lagos' }, 24)).map(item => item.id)).toEqual(['state-label']);
  });

  it('accepts live-mode catalogue responses for homepage inventory', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, environment: 'live', data: [stay('live-home', 'Ikeja')] }),
    })));
    expect((await getRayPropPublicListings({ state: 'Lagos' }, 24)).map(item => item.id)).toEqual(['live-home']);
  });

  it('reports the catalogue total per city', async () => {
    mockCatalogue({ Yaba: { data: [], total: 66 }, Surulere: { data: [], total: 89 } });
    expect(await getRayPropCityTotals(['Yaba', 'Surulere', 'Yaba'])).toEqual({ yaba: 66, surulere: 89 });
  });

  it('every guide names the catalogue cities it reads from', () => {
    for (const guide of LAGOS_AREA_GUIDES) expect(guide.partnerCities.length, guide.slug).toBeGreaterThan(0);
    const shomolu = LAGOS_AREA_GUIDES.find(g => g.slug === 'shomolu');
    const ikeja = LAGOS_AREA_GUIDES.find(g => g.slug === 'ikeja');
    expect(shomolu?.partnerCities).toEqual(expect.arrayContaining(['Gbagada', 'Ilupeju']));
    expect(ikeja?.partnerCities).toEqual(expect.arrayContaining(['Ikeja', 'Maryland', 'Magodo', 'Ogudu']));
  });
});
