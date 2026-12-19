import { describe, expect, it } from 'vitest';
import { renderMarketingCard } from './share-artwork';

const stay = {
  id: 'p1',
  title: 'Ikoyi Waterfront Two-Bedroom',
  area: 'Ikoyi',
  property_type: 'Serviced apartment',
  bedrooms: 2,
  bathrooms: 2,
  capacity: 4,
  guest_nightly_ngn: 190000,
  image_urls: ['/images/prop/living-1.jpg'],
  status: 'approved',
  verification: null,
};

describe('flyer renderer', () => {
  it('draws with the fast native painter and returns a JPEG for downloads', async () => {
    const card = await renderMarketingCard(
      { stay, cardType: 'guest', format: 'social', theme: 'midnight', targetUrl: 'https://hamlet.rest/stays/p1' },
      'jpeg',
    );
    expect(card.renderer).toBe('native');
    expect(card.mime).toBe('image/jpeg');
    expect(card.buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
  }, 60000);
});
