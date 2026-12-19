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
    expect(html).not.toContain('Verified by HAMLET');
  });
});
