import { describe, expect, it } from 'vitest';
import { pickFanPhotos } from './fanPhotos';

describe('pickFanPhotos', () => {
  it('fills the hand from partner listings when there are only two own stays', () => {
    const own = [{ image_urls: ['o1.jpg'] }, { image_urls: ['o2.jpg'] }];
    const partner = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, listing_images: [{ image_url: `p${i}.jpg` }] }));
    const photos = pickFanPhotos({ own, partner, partnerShownKeys: ['p0', 'p1', 'p2'] });
    expect(photos).toHaveLength(5);
    expect(photos[0]).toBe('p3.jpg');
  });
  it('never repeats a photo or returns blanks', () => {
    const photos = pickFanPhotos({ own: [{ image_urls: ['a.jpg', ' ', 'a.jpg'] }], partner: [{ id: 'x', listing_images: [{ image_url: 'a.jpg' }, { image_url: null }] }] });
    expect(photos).toEqual(['a.jpg']);
  });
  it('uses extra photos of own stays when needed', () => {
    expect(pickFanPhotos({ own: [{ image_urls: ['a.jpg', 'b.jpg', 'c.jpg'] }], partner: [] })).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  });
});
