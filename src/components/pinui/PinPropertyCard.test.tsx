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
    // Beds and guests are icons with a number; screen readers still hear the words.
    expect(html).toContain('2<span class="hm-sr-only"> bedrooms</span>');
    expect(html).toContain('4<span class="hm-sr-only"> guests</span>');
    expect(html).not.toContain('fees included');
    expect(html).toContain('href="/stays/ocean-view-apartment"');
  });

  it('keeps the preview to one cover image and links guests to the full gallery on the detail page', () => {
    const html = render(<PinPropertyCard stay={{ ...stay, image_urls: ['/images/prop/exterior-1.jpg'] }} />);
    expect(html).toContain('href="/stays/ocean-view-apartment"');
    expect(html).toContain('View Ocean-view 2-bed apartment in Lekki Phase 1');
    expect(html).not.toContain('View all 8 photos');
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
    expect(html).toContain('Verified<span class="pin-property-status-by"> by HAMLET</span>');
  });

  it('does not render photo navigation controls in the preview card', () => {
    const html = render(<PinPropertyCard stay={stay} />);
    expect(html).not.toContain('Previous property photo');
    expect(html).not.toContain('Next property photo');
    expect(html).not.toContain('Show photo 1');
  });

  it('does not invent unavailable property specifications', () => {
    const html = render(
      <PinPropertyCard
        stay={{ ...stay, bedrooms: null, bathrooms: null, capacity: null, image_urls: [] }}
      />,
    );
    expect(html).not.toContain('pin-property-fact');
    expect(html).toContain('Property photo coming soon');
  });

  it('never claims more verification than the listing has', () => {
    const partial = render(<PinPropertyCard stay={stay} />);
    expect(partial).not.toContain('Verified');
    // No vague second label: a card either has the full badge or none.
    expect(partial).not.toContain('Approved listing');
    expect(partial).not.toContain('pin-property-status');
    expect(partial).not.toContain('HAMLET stay');
  });

  it('shows only the real price; the notes live on the stay page', () => {
    const html = render(<PinPropertyCard stay={{ ...stay, guest_nightly_ngn: 1_249_000 }} />);
    // A price that cannot be shortened exactly is shown in full, never rounded.
    expect(html).toContain('₦1,249,000');
    expect(html).not.toContain('fees included');
    expect(html).not.toContain('/ night');
  });

  it('removes the "Mende" prefix from area names', () => {
    const html = render(<PinPropertyCard stay={{ ...stay, area: 'Mende Maryland' }} />);
    expect(html).toContain('>Maryland<');
    expect(html).not.toContain('Mende');
  });

  it('shows the stay total only once dates are chosen, adding cleaning once', () => {
    expect(render(<PinPropertyCard stay={stay} />)).not.toContain('pin-property-total');
    const trip = { checkIn: '2027-03-10', checkOut: '2027-03-13' };
    expect(render(<PinPropertyCard stay={stay} trip={trip} />)).toContain('<b>₦300,000</b> <span>/ 3 nights</span>');
    const withCleaning = render(<PinPropertyCard stay={{ ...stay, cleaning_fee: 15000 }} trip={trip} />);
    expect(withCleaning).toContain('<b>₦315,000</b> <span>/ 3 nights</span>');
    expect(withCleaning).not.toContain('About');
    expect(render(<PinPropertyCard stay={stay} trip={{ ...trip, checkOut: '2027-03-11' }} />)).toContain('<span>/ 1 night</span>');
  });

  it('shows no total when the nightly price is unknown', () => {
    const html = render(<PinPropertyCard stay={{ ...stay, guest_nightly_ngn: null }} trip={{ checkIn: '2027-03-10', checkOut: '2027-03-13' }} />);
    expect(html).toContain('Price on request');
    expect(html).not.toContain('pin-property-total');
  });
});
