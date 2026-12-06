import { describe, expect, it } from 'vitest';
import { projectListing } from './projection';

describe('projectListing', () => {
  it('keeps only the public allow-list and cleans hidden characters', () => {
    const out = projectListing({
      id: 'A1',
      title: 'Flat​ in Yaba',
      state: 'Lagos',
      bedrooms: 2,
      price_per_night: 4_000_000,
      host_email: 'owner@example.com',
      exact_address: '1 Secret Street',
      amenities: ['Wi​-Fi', 5, 'Pool'],
      listing_images: [{ image_url: 'https://cdn.example.com/a.jpg', is_primary: true }, { image_url: 5 }, null],
    });
    expect(out.title).toBe('Flat in Yaba');
    expect(out.amenities).toEqual(['Wi-Fi', 'Pool']);
    expect(out.listing_images).toEqual([{ image_url: 'https://cdn.example.com/a.jpg', is_primary: true }]);
    expect(Object.keys(out)).not.toEqual(expect.arrayContaining(['host_email', 'exact_address']));
    expect(JSON.stringify(out)).not.toContain('owner@example.com');
    expect(JSON.stringify(out)).not.toContain('Secret Street');
  });

  it('ignores values of the wrong type', () => {
    const out = projectListing({ title: 5, bedrooms: '2', amenities: 'x' });
    expect(out.title).toBeUndefined();
    expect(out.bedrooms).toBeUndefined();
    expect(out.amenities).toBeUndefined();
  });
});
