/**
 * HAMLET's own listings must not depend on the partner catalogue (RayProp). Each public page that
 * uses the catalogue is run with it failing in different ways; HAMLET's own stay must still be there.
 */
import { createElement, isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRayPropAreaListings, getRayPropCityTotals, getRayPropPublicListings } from './rayprop-public';

const own = vi.hoisted(() => ({
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'own-stay-yaba',
  title: 'Own Stay Yaba',
  area: 'Yaba',
  public_address: 'Yaba, Lagos',
  property_type: 'Apartment',
  bedrooms: 2,
  bathrooms: 2,
  capacity: 4,
  guest_nightly_ngn: 100000,
  image_urls: ['https://example.supabase.co/own.jpg'],
  amenities: [],
  house_rules: [],
  status: 'approved',
  verification: null,
  created_at: '2026-01-01T00:00:00Z',
}));

vi.mock('@/lib/supabase-public', () => {
  // Every query method chains; awaiting the chain answers with HAMLET's one stay.
  const query = (single: boolean): object => new Proxy({}, {
    get: (_target, name) => {
      if (name === 'then') return (resolve: (value: unknown) => void) => resolve({ data: single ? own : [own], error: null });
      return () => query(single || name === 'maybeSingle');
    },
  });
  return { getPublicSupabase: () => ({ from: () => query(false), rpc: async () => ({ data: [], error: null }) }) };
});
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('notFound'); },
  permanentRedirect: () => { throw new Error('redirect'); },
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const respond = (body: string, status = 200) => async () => new Response(body, { status });
const catalogue = (data: unknown) => respond(JSON.stringify({ ok: true, environment: 'live', data }));
const timedOut = async () => { throw new DOMException('The operation timed out.', 'TimeoutError'); };

const FAILURES: Array<[string, () => Promise<Response>]> = [
  ['times out', timedOut],
  ['throws', async () => { throw new TypeError('fetch failed'); }],
  ['returns 500', respond(JSON.stringify({ ok: false }), 500)],
  ['returns a web page', respond('<!doctype html><title>Error</title>')],
  ['returns nothing useful', respond('null')],
  ['says ok: false', respond(JSON.stringify({ ok: false, data: [] }))],
  ['sends no list', catalogue(null)],
];

/** Answers that look right but hold broken items. */
const BROKEN_ITEMS: Array<[string, unknown[]]> = [
  ['null items', [null]],
  ['items that are not objects', ['x', 7]],
  ['items with no fields', [{}]],
  ['fields of the wrong type', [{ id: 'bad', state: 9, city: 'Yaba', listing_images: 'x' }]],
  ['null photos', [{ id: 'bad', state: 'Lagos', listing_images: [null] }]],
];

function useProvider(answer: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(answer));
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('partner catalogue functions come back empty, without throwing', () => {
  it.each(FAILURES)('when the catalogue %s', async (_name, answer) => {
    useProvider(answer);
    await expect(getRayPropPublicListings({ state: 'Lagos' })).resolves.toEqual([]);
    await expect(getRayPropAreaListings(['Yaba', 'Ikeja'])).resolves.toEqual([]);
    await expect(getRayPropCityTotals(['Yaba'])).resolves.toEqual({ yaba: 0 });
  });

  it.each(BROKEN_ITEMS)('when it sends %s', async (_name, data) => {
    useProvider(catalogue(data));
    await expect(getRayPropPublicListings({ state: 'Lagos' })).resolves.toEqual([]);
    await expect(getRayPropAreaListings(['Yaba'])).resolves.toEqual([]);
  });

  it('keeps the good listings that arrive next to broken ones', async () => {
    const good = { id: 'good', state: 'Lagos', city: 'Yaba', listing_images: [{ image_url: 'https://example.com/a.jpg' }] };
    useProvider(catalogue([null, { id: 'bad', state: 9 }, good]));
    expect((await getRayPropPublicListings({ state: 'Lagos' })).map(stay => stay.id)).toEqual(['good']);
    expect((await getRayPropAreaListings(['Yaba'])).map(stay => stay.id)).toEqual(['good']);
  });
});

/** Finds the props of the first element in a page's tree that has the given prop. */
function findProps(node: ReactNode, prop: string): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findProps(child, prop);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  return prop in node.props ? node.props : findProps(node.props.children as ReactNode, prop);
}

const ids = (stays: unknown) => (stays as Array<{ id: string }>).map(stay => stay.id);

describe('public pages keep HAMLET listings while the partner catalogue fails', () => {
  it.each([...FAILURES, ['sends null items', catalogue([null])] as (typeof FAILURES)[number]])(
    'home and area pages, when the catalogue %s',
    async (_name, answer) => {
      useProvider(answer);
      const { default: HomePage } = await import('../../app/page');
      const home = findProps(await HomePage(), 'featuredStays')!;
      expect((home.featuredStays as Array<{ stay: { id: string } }>).map(item => item.stay.id)).toEqual([own.id]);
      expect(home.rayPropStays).toEqual([]);

      const { default: AreaPage } = await import('../../app/lagos/[area]/page');
      const area = findProps(await AreaPage({ params: Promise.resolve({ area: 'yaba' }) }), 'partnerStays')!;
      expect(ids(area.stays)).toEqual([own.id]);
      expect(area.partnerStays).toEqual([]);
    },
  );

  // /stays reads the catalogue itself rather than through rayprop-public.
  it.each([...FAILURES, ...BROKEN_ITEMS.map(([name, items]): (typeof FAILURES)[number] => [`sends ${name}`, catalogue(items)])])('the stays page, when the catalogue %s', async (_name, answer) => {
    useProvider(answer);
    const { default: StaysPage } = await import('../../app/stays/page');
    const props = findProps(await StaysPage({ searchParams: Promise.resolve({}) }), 'approvedStays')!;
    expect(ids(props.approvedStays)).toEqual([own.id]);
    expect(props.rayPropStays).toEqual([]);
    expect(props.queryError).toBe(false);
  });

  it('never makes the stays page wait more than five seconds for the catalogue', async () => {
    useProvider(timedOut);
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const { default: StaysPage } = await import('../../app/stays/page');
    await StaysPage({ searchParams: Promise.resolve({}) });
    const limits = timeout.mock.calls.map(([ms]) => ms);
    timeout.mockRestore();
    expect(limits).toHaveLength(2);
    expect(Math.max(...limits)).toBeLessThanOrEqual(5000);
  });

  it('shows the HAMLET stay in the rendered area page with the catalogue down', async () => {
    useProvider(timedOut);
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { default: AreaPage } = await import('../../app/lagos/[area]/page');
    const { CurrencyProvider } = await import('./currency');
    const page = await AreaPage({ params: Promise.resolve({ area: 'yaba' }) });
    const html = renderToStaticMarkup(createElement(CurrencyProvider, null, page));
    expect(html).toContain('Own Stay Yaba');
  });

  it('never asks the catalogue for a HAMLET stay’s own page', async () => {
    const provider = vi.fn(timedOut);
    vi.stubGlobal('fetch', provider);
    const { default: StayPage, generateMetadata } = await import('../../app/stays/[id]/page');
    const params = Promise.resolve({ id: own.slug });
    await expect(generateMetadata({ params })).resolves.toMatchObject({ title: 'Own Stay Yaba in Yaba' });
    await expect(StayPage({ params })).resolves.toBeTruthy();
    expect(provider).not.toHaveBeenCalled();
  });
});
