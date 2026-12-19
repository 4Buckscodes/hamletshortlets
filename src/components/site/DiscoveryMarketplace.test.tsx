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

describe('RayPropStayCard source labelling', () => {
  it('distinguishes RayProp-sourced inventory from HAMLET verification badges', () => {
    const html = render(<RayPropStayCard stay={rayPropStay} />);

    expect(html).toContain('aria-label="RayProp-sourced partner listing"');
    expect(html).toContain('>RayProp partner</span>');
    expect(html).not.toContain('HAMLET stay');
    expect(html).not.toContain('Verified by HAMLET');
  });
});
