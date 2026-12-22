import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CurrencyProvider } from '@/lib/currency';
import { RayPropStayCard, type RayPropListingSummary } from './DiscoveryMarketplace';

function render(ui: ReactElement) {
  return renderToStaticMarkup(<CurrencyProvider>{ui}</CurrencyProvider>);
}

const rayPropStay: RayPropListingSummary = {
  id: 'rayprop-123',
  title: 'Partner-sourced Lekki apartment',
  city: 'Lekki',
  state: 'Lagos',
  neighborhood: 'Lekki Phase 1',
  price_per_night: 10_000_000,
  listing_images: [{ image_url: '/images/prop/exterior-1.jpg', is_primary: true }],
};

describe('HAMLET public stay card branding', () => {
  it('does not expose inventory source or imply HAMLET verification', () => {
    const html = render(<RayPropStayCard stay={rayPropStay} />);

    expect(html).not.toContain('RayProp');
    expect(html).not.toContain('partner-supplied');
    expect(html).not.toContain('HAMLET stay');
    expect(html).not.toContain('Verified');
  });

  it('calls the stay total approximate, because HAMLET confirms the final price after the request', () => {
    const html = render(<RayPropStayCard stay={rayPropStay} trip={{ checkIn: '2027-03-10', checkOut: '2027-03-12' }} />);
    // ₦100,000 supplied + 20% = ₦120,000 a night.
    expect(html).toContain('<b>About ₦240,000</b> <span>/ 2 nights</span>');
  });

  it('carries the chosen dates to the stay page', () => {
    const html = render(<RayPropStayCard stay={rayPropStay} tripParams="?checkIn=2027-03-10&checkOut=2027-03-12" />);
    expect(html).toContain('checkIn=2027-03-10&amp;checkOut=2027-03-12');
  });
});
