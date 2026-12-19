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
    const traversal = ['', 'images', 'prop', '..', 'secret.jpg'].join('/');
    expect(optimizedImageProps(traversal)).toEqual({ src: traversal });
    expect(optimizedImageProps('/uploads/a.jpg')).toEqual({ src: '/uploads/a.jpg' });
    const withQuery = ['', 'images', 'a.jpg?x=1'].join('/');
    expect(optimizedImageProps(withQuery)).toEqual({ src: withQuery });
    expect(optimizedImageProps('not a url')).toEqual({ src: 'not a url' });
  });

  it('routes photos shipped in /public through the optimiser', () => {
    const props = optimizedImageProps('/images/prop/pool-1.jpg');
    expect(props.src).toBe('/_next/image?url=%2Fimages%2Fprop%2Fpool-1.jpg&w=640&q=72');
    expect(props.srcSet).toContain('url=%2Fimages%2Fprop%2Fpool-1.jpg&w=256&q=72 256w');
  });
});
