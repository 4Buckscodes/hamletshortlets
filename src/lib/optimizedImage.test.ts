import { describe, expect, it } from 'vitest';
import { optimizedImageProps, optimizedImageUrl } from './optimizedImage';

describe('optimizedImageProps', () => {
  it('routes Supabase and Unsplash photos through the Next image optimiser', () => {
    const props = optimizedImageProps('https://abc.supabase.co/storage/v1/object/public/p/1.jpg');
    expect(props.src).toBe('/_next/image?url=https%3A%2F%2Fabc.supabase.co%2Fstorage%2Fv1%2Fobject%2Fpublic%2Fp%2F1.jpg&w=640&q=72');
    expect(props.srcSet).toContain(' 256w');
    expect(props.srcSet).toContain(' 384w');
    expect(props.srcSet).toContain(' 828w');
    expect(optimizedImageUrl('https://images.unsplash.com/photo-1', 640)).toContain('/_next/image?url=');
  });

  it('leaves hosts that are not allowed in next.config untouched', () => {
    expect(optimizedImageProps('https://cdn.partner.example/a.jpg')).toEqual({ src: 'https://cdn.partner.example/a.jpg' });
    expect(optimizedImageProps('/images/lagos-hero.jpg')).toEqual({ src: '/images/lagos-hero.jpg' });
    expect(optimizedImageProps('not a url')).toEqual({ src: 'not a url' });
  });
});
