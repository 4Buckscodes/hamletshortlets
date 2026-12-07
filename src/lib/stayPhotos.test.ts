import { describe, expect, it } from 'vitest';
import { hasOwnStayPhoto, hasProviderStayPhoto } from './stayPhotos';

describe('stay photo checks', () => {
  it('counts own stays with at least one non-blank photo', () => {
    expect(hasOwnStayPhoto({ image_urls: ['/a.jpg'] })).toBe(true);
    expect(hasOwnStayPhoto({ image_urls: ['  ', ''] })).toBe(false);
    expect(hasOwnStayPhoto({ image_urls: [] })).toBe(false);
    expect(hasOwnStayPhoto({})).toBe(false);
    expect(hasOwnStayPhoto({ image_urls: null })).toBe(false);
  });
  it('counts partner stays with at least one non-blank photo', () => {
    expect(hasProviderStayPhoto({ listing_images: [{ image_url: 'https://x/y.jpg' }] })).toBe(true);
    expect(hasProviderStayPhoto({ listing_images: [{ image_url: '' }, {}] })).toBe(false);
    expect(hasProviderStayPhoto({})).toBe(false);
  });
});
