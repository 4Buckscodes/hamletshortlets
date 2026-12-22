import type { NextConfig } from 'next';

const SHARE_ARTWORK_TRACED_ASSETS = [
  './node_modules/@fontsource/inter/files/inter-latin-400-normal.woff',
  './node_modules/@fontsource/inter/files/inter-latin-ext-400-normal.woff',
  './node_modules/@fontsource/inter/files/inter-latin-600-normal.woff',
  './node_modules/@fontsource/inter/files/inter-latin-ext-600-normal.woff',
  './node_modules/@fontsource/inter/files/inter-latin-700-normal.woff',
  './node_modules/@fontsource/inter/files/inter-latin-ext-700-normal.woff',
  './node_modules/@fontsource/playfair-display/files/playfair-display-latin-500-normal.woff',
  './node_modules/@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff',
  './public/images/lagos-hero.jpg',
  './public/images/prop/living-1.jpg',
];

// Script policy. Scripts may only come from our own origin (plus Next's inline bootstrap, which a static, CDN-cached
// site cannot nonce without turning every page dynamic). Other origins are limited to what the site really uses:
// Supabase (data, storage, functions), YouTube, Vimeo and Instagram players, and https images (partner photos).
const SUPABASE_ORIGINS = 'https://*.supabase.co';
// Google Analytics hosts are allowed only when a GA4 measurement id is configured.
const ANALYTICS_ENABLED = /^G-[A-Z0-9]{6,}$/.test((process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? '').trim());
// The Meta Pixel hosts are allowed only when a pixel id is configured.
const META_PIXEL_ENABLED = /^\d{15,16}$/.test((process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '').trim());
const ANALYTICS_SCRIPT = `${ANALYTICS_ENABLED ? ' https://www.googletagmanager.com' : ''}${META_PIXEL_ENABLED ? ' https://connect.facebook.net' : ''}`;
const ANALYTICS_CONNECT = `${ANALYTICS_ENABLED ? ' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com' : ''}${META_PIXEL_ENABLED ? ' https://www.facebook.com https://connect.facebook.net' : ''}`;
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${ANALYTICS_SCRIPT}${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${SUPABASE_ORIGINS} wss://*.supabase.co${ANALYTICS_CONNECT}`,
  `media-src 'self' blob: ${SUPABASE_ORIGINS}`,
  'frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://www.instagram.com',
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');

// Browser hardening that cannot break the app: no framing, no plugins, no base-tag tricks, forms post only to ourselves,
// HTTPS only, no MIME sniffing, and a tight referrer and permissions policy.
const SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(self), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['sharp', '@resvg/resvg-js'],
  outputFileTracingIncludes: {
    '/api/og/default': SHARE_ARTWORK_TRACED_ASSETS,
    '/api/og/property/[id]': SHARE_ARTWORK_TRACED_ASSETS,
    '/api/partner/share/card': SHARE_ARTWORK_TRACED_ASSETS,
    '/api/share/qr': SHARE_ARTWORK_TRACED_ASSETS,
  },
  async redirects() {
    return [
      { source: '/terms', destination: '/legal#terms', permanent: true },
      { source: '/privacy', destination: '/legal#privacy', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      {
        // Keep *.vercel.app mirrors out of search results so hamlet.rest stays the canonical site.
        source: '/:path*',
        has: [{ type: 'host', value: '.*\\.vercel\\.app$' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
  images: {
    // Listing photos are served through /_next/image; keep optimised copies for a month so repeat visits hit the cache.
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
};

export default nextConfig;
