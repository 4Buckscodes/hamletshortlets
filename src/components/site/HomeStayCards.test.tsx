import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CurrencyProvider } from '@/lib/currency';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { PinPropertyCard } from '@/components/pinui/PinPropertyCard';
import { RayPropStayCard, type RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import { HomeRayPropCard, HomeStayCard } from './HomeStayCards';

const render = (ui: ReactElement) => renderToStaticMarkup(<CurrencyProvider>{ui}</CurrencyProvider>);

const own = {
  id: 'stay-1',
  slug: 'ocean-view-apartment',
  title: 'Ocean-view 2-bed apartment',
  area: 'Lekki Phase 1',
  property_type: 'apartment',
  status: 'approved',
  bedrooms: 2,
  bathrooms: 2,
  capacity: 4,
  guest_nightly_ngn: 100000,
  image_urls: ['https://abc.supabase.co/storage/v1/object/public/p/1.jpg'],
  verification: { ownership: 'verified' },
  trust_label: 'Documents reviewed',
} as unknown as PublicStayRecord;

const partner: RayPropListingSummary = {
  id: 'ray-9',
  title: 'Yaba studio',
  city: 'Yaba',
  state: 'Lagos',
  neighborhood: 'Yaba',
  bedrooms: 1,
  bathrooms: 1,
  max_guests: 2,
  price_per_night: 4500000,
  listing_images: [{ image_url: 'https://abc.supabase.co/storage/v1/object/public/p/2.jpg', is_primary: true }],
};

describe('homepage server cards match the interactive cards', () => {
  it('draws a HAMLET stay exactly like PinPropertyCard', () => {
    expect(render(<HomeStayCard stay={own} />)).toBe(render(<PinPropertyCard stay={own} />));
    expect(render(<HomeStayCard stay={own} priority />)).toBe(render(<PinPropertyCard stay={own} priority />));
  });

  it('draws a partner stay exactly like RayPropStayCard', () => {
    expect(render(<HomeRayPropCard stay={partner} />)).toBe(render(<RayPropStayCard stay={partner} />));
    expect(render(<HomeRayPropCard stay={partner} priority />)).toBe(render(<RayPropStayCard stay={partner} priority />));
  });

  it('covers stays with no photo and no price', () => {
    const bare = { ...own, image_urls: [], guest_nightly_ngn: 0 } as unknown as PublicStayRecord;
    expect(render(<HomeStayCard stay={bare} />)).toBe(render(<PinPropertyCard stay={bare} />));
    const bareRay = { id: 'ray-1', title: '', listing_images: [] } as RayPropListingSummary;
    expect(render(<HomeRayPropCard stay={bareRay} />)).toBe(render(<RayPropStayCard stay={bareRay} />));
  });
});
