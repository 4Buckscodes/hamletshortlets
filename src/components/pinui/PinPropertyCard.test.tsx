import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CurrencyProvider } from '@/lib/currency';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { PinPropertyCard } from './PinPropertyCard';

function render(ui: ReactElement) {
  return renderToStaticMarkup(<CurrencyProvider>{ui}</CurrencyProvider>);
}

const stay = {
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
  image_urls: ['/images/prop/exterior-1.jpg', '/images/prop/living-1.jpg'],
  verification: { ownership: 'verified' },
  trust_label: 'Documents reviewed',
} as unknown as PublicStayRecord;

describe('PinPropertyCard', () => {
  it('uses public listing data and links the reserve action to the stay details', () => {
    const html = render(<PinPropertyCard stay={stay} />);
    expect(html).toContain('Ocean-view 2-bed apartment');
    expect(html).toContain('Lekki Phase 1');
    expect(html).toContain('2 beds');
    expect(html).toContain('2 baths');
    expect(html).toContain('4 guests');
    expect(html).toContain('Reserve Now');
    expect(html).toContain('Approved listing');
    expect(html).toContain('fees included');
    expect(html).toContain('href="/stays/ocean-view-apartment"');
  });

  it('directs guests to the detail page for the full gallery when only a cover photo is supplied', () => {
    const html = render(
      <PinPropertyCard
        stay={{ ...stay, image_urls: ['/images/prop/exterior-1.jpg'] }}
        photoCount={8}
      />,
    );
    expect(html).toContain('View all 8 photos');
    expect(html).toContain('View all 8 photos of Ocean-view 2-bed apartment in Lekki Phase 1');
    expect(html).not.toContain('Next property photo');
  });

  it('shows the stronger trust label only when all four verification pillars are complete', () => {
    const html = render(
      <PinPropertyCard
        stay={{
          ...stay,
          verification: {
            ownership: 'verified',
            identity: 'verified',
            authority: 'verified',
            inspection: 'verified',
          },
        }}
      />,
    );
    expect(html).toContain('Verified by HAMLET');
  });

  it('offers accessible gallery controls when more than one photo is available', () => {
    const html = render(<PinPropertyCard stay={stay} photoCount={2} />);
    expect(html).toContain('Previous property photo');
    expect(html).toContain('Next property photo');
    expect(html).toContain('Show photo 1');
    expect(html).toContain('Show photo 2');
  });

  it('does not invent unavailable property specifications', () => {
    const html = render(
      <PinPropertyCard
        stay={{ ...stay, bedrooms: null, bathrooms: null, capacity: null, image_urls: [] }}
      />,
    );
    expect(html).not.toContain('beds');
    expect(html).not.toContain('baths');
    expect(html).not.toContain('guests');
    expect(html).toContain('Property photos coming soon');
  });
});
