/**
 * Routes photos through the Next.js image optimiser (/_next/image) so cards download a right-sized,
 * compressed WebP/AVIF instead of the original upload. Only hosts allowed in next.config.ts
 * `images.remotePatterns` can be optimised; any other URL (e.g. partner feeds) is returned unchanged.
 */
const OPTIMISABLE_HOSTS = [/\.supabase\.co$/i, /^images\.unsplash\.com$/i];

/** Widths must match Next's default deviceSizes/imageSizes (256, 384, 640, 750, 828, 1080, ...). Cards sit two to a row on phones, so a card is about half the viewport wide. */
export const CARD_IMAGE_WIDTHS = [256, 384, 640, 828] as const;
export const CARD_IMAGE_SIZES = '(max-width: 1100px) 50vw, 360px';

/** Photos shipped in /public (e.g. /images/prop/pool-1.jpg) are optimised too; Next serves local images with no config. Query strings are not allowed for local sources. */
const LOCAL_PHOTO = /^\/images\/[\w./-]+\.(?:jpe?g|png|webp)$/i;

function canOptimise(src: string): boolean {
  if (LOCAL_PHOTO.test(src) && !src.includes('..')) return true;
  if (!/^https:\/\//i.test(src)) return false;
  try {
    const { hostname } = new URL(src);
    return OPTIMISABLE_HOSTS.some(pattern => pattern.test(hostname));
  } catch {
    return false;
  }
}

export function optimizedImageUrl(src: string, width: number, quality = 72): string {
  if (!canOptimise(src)) return src;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality}`;
}

/** Props for an <img> that should load a responsive, optimised copy of `src`. */
export function optimizedImageProps(src: string): { src: string; srcSet?: string; sizes?: string } {
  if (!canOptimise(src)) return { src };
  return {
    src: optimizedImageUrl(src, 640),
    srcSet: CARD_IMAGE_WIDTHS.map(width => `${optimizedImageUrl(src, width)} ${width}w`).join(', '),
    sizes: CARD_IMAGE_SIZES,
  };
}
