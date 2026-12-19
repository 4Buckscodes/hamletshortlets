import { isAllowedArtworkPhotoUrl, readBodyWithLimit } from './artworkPhotoPolicy';
import React from 'react';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import {
  formatAccommodationLabel,
  formatBedroomCountLabel,
  getStayTrustStatus,
  getValidGuestNightlyNgn,
  getValidPublicGuestNightlyNgn,
} from './discovery';
import { formatNaira } from './pricing';
import {
  getMarketingFormatSpec,
  HAMLET_SHARE_ORIGIN,
  type MarketingCardFormat,
  type MarketingCardTheme,
  type MarketingCardType,
  type PartnerDealTerms,
} from './share-engine';
import { generateQrCodeDataUrl } from './share-qr';
import { buildMarketingCardElement, renderOgHamletLogo, type PropertyOgInput } from './share-card-layout';

type SatoriFont = {
  name: string;
  data: Buffer;
  weight: 400 | 500 | 600 | 700;
  style: 'normal';
};

type SharpPipeline = {
  rotate: () => SharpPipeline;
  resize: (opts: {
    width: number;
    height: number;
    fit: 'inside';
    withoutEnlargement: boolean;
  }) => SharpPipeline;
  jpeg: (opts: { quality: number; mozjpeg?: boolean }) => SharpPipeline;
  toBuffer: () => Promise<Buffer>;
};

type SharpFactory = (input: Buffer) => SharpPipeline;

/** `sharp` reading raw RGBA pixels (what the native rasteriser produces) straight into a JPEG. */
type RawSharpFactory = (
  input: Buffer,
  opts: { raw: { width: number; height: number; channels: 4 } },
) => {
  jpeg: (opts: { quality: number; chromaSubsampling: string }) => {
    toBuffer: () => Promise<Buffer>;
  };
};

let cachedFonts: SatoriFont[] | null = null;
let cachedSharp: SharpFactory | false | null = null;
const cachedPublicImages = new Map<string, string>();

const EMBEDDED_ARCHITECTURAL_FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0e1f3b"/>
      <stop offset="55%" stop-color="#22302A"/>
      <stop offset="100%" stop-color="#101A14"/>
    </linearGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#d4b268" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#d4b268" stop-opacity="0.04"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="900" fill="url(#bg)"/>
  <rect x="72" y="72" width="1056" height="756" rx="28" fill="none" stroke="url(#brass)" stroke-width="2"/>
  <circle cx="980" cy="180" r="260" fill="#d4b268" fill-opacity="0.08"/>
  <circle cx="220" cy="760" r="320" fill="#d4b268" fill-opacity="0.06"/>
</svg>`;

const EMBEDDED_FALLBACK_DATA_URL = `data:image/svg+xml;base64,${Buffer.from(
  EMBEDDED_ARCHITECTURAL_FALLBACK_SVG,
  'utf8',
).toString('base64')}`;

function getOptionalSharp(): SharpFactory | null {
  if (cachedSharp === false) return null;
  if (cachedSharp) return cachedSharp;
  try {
    const req = createRequire(import.meta.url);
    const mod = req('sharp') as SharpFactory | { default?: SharpFactory };
    const fn = typeof mod === 'function' ? mod : mod?.default;
    if (typeof fn === 'function') {
      cachedSharp = fn;
      return fn;
    }
  } catch {
    // Optional in minimal runtimes; magic-byte fallback handles standard JPEG/PNG
  }
  cachedSharp = false;
  return null;
}

function readTracedFontFile(literalFromRoot: string): Buffer | null {
  const candidates = [
    path.join(process.cwd(), literalFromRoot),
    path.resolve(process.cwd(), '..', literalFromRoot),
  ];
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) {
        return readFileSync(candidate);
      }
    } catch {
      // Try next candidate path
    }
  }
  return null;
}

function loadShareArtworkFonts(): SatoriFont[] {
  if (cachedFonts) return cachedFonts;

  // Explicit literal relative paths allow Next.js `@vercel/nft` static tracing in
  // addition to `outputFileTracingIncludes` in `next.config.ts`.
  const fontSpecs: Array<{
    name: string;
    relPath: string;
    weight: 400 | 500 | 600 | 700;
  }> = [
    {
      name: 'Inter',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-400-normal.woff',
      ),
      weight: 400,
    },
    {
      name: 'InterExt',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-ext-400-normal.woff',
      ),
      weight: 400,
    },
    {
      name: 'Inter',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-600-normal.woff',
      ),
      weight: 600,
    },
    {
      name: 'InterExt',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-ext-600-normal.woff',
      ),
      weight: 600,
    },
    {
      name: 'Inter',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-700-normal.woff',
      ),
      weight: 700,
    },
    {
      name: 'InterExt',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/inter/files/inter-latin-ext-700-normal.woff',
      ),
      weight: 700,
    },
    {
      name: 'Playfair Display',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/playfair-display/files/playfair-display-latin-500-normal.woff',
      ),
      weight: 500,
    },
    {
      name: 'Playfair Display',
      relPath: path.join(
        process.cwd(),
        'node_modules/@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff',
      ),
      weight: 700,
    },
  ];

  const loaded: SatoriFont[] = [];
  for (const spec of fontSpecs) {
    try {
      if (existsSync(spec.relPath)) {
        loaded.push({
          name: spec.name,
          data: readFileSync(spec.relPath),
          weight: spec.weight,
          style: 'normal',
        });
        continue;
      }
    } catch {
      // Fall through to secondary lookup
    }
    const relFromCwd = path.relative(process.cwd(), spec.relPath);
    const fallbackBuf = readTracedFontFile(relFromCwd);
    if (fallbackBuf) {
      loaded.push({
        name: spec.name,
        data: fallbackBuf,
        weight: spec.weight,
        style: 'normal',
      });
    }
  }

  if (loaded.length > 0) {
    cachedFonts = loaded;
  }
  return loaded;
}

function detectSupportedSatoriRasterMime(bytes: Buffer): 'image/jpeg' | 'image/png' | null {
  if (bytes.length < 12) return null;
  // JPEG SOI: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  return null;
}

/**
 * Normalizes property photo bytes into a Satori-compatible `data:` URL.
 * Converts WebP (from HAMLET's client-side `imageOptimiser.ts`), EXIF-rotated JPEGs,
 * and oversized uploads into compact baseline sRGB JPEG via `sharp` when available.
 */
async function normalizePhotoBytesForSatori(bytes: Buffer): Promise<string | null> {
  if (!bytes || bytes.byteLength < 64 || bytes.byteLength > 12 * 1024 * 1024) {
    return null;
  }

  const sharpFn = getOptionalSharp();
  if (sharpFn) {
    try {
      const normalizedJpeg = await sharpFn(bytes)
        .rotate()
        .resize({
          width: 1200,
          height: 1200,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 86, mozjpeg: false })
        .toBuffer();

      if (normalizedJpeg.byteLength > 64) {
        return `data:image/jpeg;base64,${normalizedJpeg.toString('base64')}`;
      }
    } catch {
      // Fall back to direct magic-byte check below
    }
  }

  const mime = detectSupportedSatoriRasterMime(bytes);
  if (!mime) {
    return null;
  }
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function loadLocalPublicImageDataUrl(relPath: string): Promise<string> {
  const cleanRel = relPath.replace(/^\/+/, '');
  const existing = cachedPublicImages.get(cleanRel);
  if (existing) return existing;

  const fullPath = path.join(process.cwd(), 'public', cleanRel);
  try {
    if (existsSync(fullPath)) {
      const bytes = readFileSync(fullPath);
      const normalized = await normalizePhotoBytesForSatori(bytes);
      if (normalized) {
        cachedPublicImages.set(cleanRel, normalized);
        return normalized;
      }
    }
  } catch {
    // On serverless hosts where `public/` is served from Edge CDN instead of `/var/task/public`,
    // fall through to origin fetch below.
  }

  const siteOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || HAMLET_SHARE_ORIGIN
  ).replace(/\/+$/, '');

  try {
    const response = await fetch(`${siteOrigin}/${cleanRel}`, {
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer());
      const normalized = await normalizePhotoBytesForSatori(bytes);
      if (normalized) {
        cachedPublicImages.set(cleanRel, normalized);
        return normalized;
      }
    }
  } catch {
    // Offline or unreachable CDN; use embedded SVG backdrop
  }

  return EMBEDDED_FALLBACK_DATA_URL;
}

const REMOTE_PHOTO_CACHE_MAX = 24;
const REMOTE_PHOTO_CACHE_TTL_MS = 10 * 60 * 1000;
const remotePhotoCache = new Map<string, { dataUrl: string; at: number }>();

function readRemotePhotoCache(url: string): string | null {
  const hit = remotePhotoCache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > REMOTE_PHOTO_CACHE_TTL_MS) {
    remotePhotoCache.delete(url);
    return null;
  }
  // Refresh recency so frequently used photos stay.
  remotePhotoCache.delete(url);
  remotePhotoCache.set(url, hit);
  return hit.dataUrl;
}

function writeRemotePhotoCache(url: string, dataUrl: string): void {
  remotePhotoCache.set(url, { dataUrl, at: Date.now() });
  while (remotePhotoCache.size > REMOTE_PHOTO_CACHE_MAX) {
    const oldest = remotePhotoCache.keys().next().value;
    if (oldest === undefined) break;
    remotePhotoCache.delete(oldest);
  }
}

export async function resolveArtworkPhotoDataUrl(
  rawUrl?: string | null,
  fallbackPublicPath = 'images/prop/living-1.jpg',
): Promise<{ dataUrl: string; isFallback: boolean }> {
  const trimmed = rawUrl?.trim() || '';
  if (!trimmed) {
    return {
      dataUrl: await loadLocalPublicImageDataUrl(fallbackPublicPath),
      isFallback: true,
    };
  }

  if (trimmed.startsWith('/images/')) {
    const localUrl = await loadLocalPublicImageDataUrl(trimmed);
    const isFallback = localUrl === EMBEDDED_FALLBACK_DATA_URL;
    return {
      dataUrl: localUrl,
      isFallback,
    };
  }

  // Only fetch photos from hosts we trust (see artworkPhotoPolicy); anything else falls back to the stock photo.
  if (isAllowedArtworkPhotoUrl(trimmed)) {
    // A partner changes theme, format and options many times on one stay; fetching and resizing the
    // same photo on every render was the slowest step, so keep recent ones.
    const cached = readRemotePhotoCache(trimmed);
    if (cached) return { dataUrl: cached, isFallback: false };
    try {
      const response = await fetch(trimmed, {
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
      });
      const photoBytes = response.ok ? await readBodyWithLimit(response) : null;
      if (photoBytes) {
        const normalized = await normalizePhotoBytesForSatori(Buffer.from(photoBytes));
        if (normalized) {
          writeRemotePhotoCache(trimmed, normalized);
          return {
            dataUrl: normalized,
            isFallback: false,
          };
        }
      }
    } catch {
      // Fall through cleanly to local hospitality fallback
    }
  }

  return {
    dataUrl: await loadLocalPublicImageDataUrl(fallbackPublicPath),
    isFallback: true,
  };
}

/**
 * Default website Open Graph social preview (`1200 × 630`) for `https://hamlet.rest`.
 */
export async function renderHamletDefaultOgBuffer(): Promise<Buffer> {
  const fonts = loadShareArtworkFonts();
  const heroDataUrl = await loadLocalPublicImageDataUrl('images/lagos-hero.jpg');

  const renderWithHero = async (imgSrc: string): Promise<Buffer> => {
    const response = new ImageResponse(
      (
        <div
          style={{
            display: 'flex',
            width: 1200,
            height: 630,
            backgroundColor: '#0e1f3b',
            color: '#FFFFFF',
            fontFamily: 'Inter, InterExt',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Left editorial brand column */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: 650,
              height: 630,
              padding: '54px 56px',
              backgroundColor: '#0e1f3b',
              borderRight: '2px solid rgba(217,242,75,0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              {renderOgHamletLogo({ light: true, markSize: 50, wordSize: 30 })}
              <div
                style={{
                  display: 'flex',
                  padding: '6px 14px',
                  borderRadius: 999,
                  border: '1px solid rgba(217,242,75,0.55)',
                  backgroundColor: 'rgba(217,242,75,0.14)',
                  color: '#EEF8B8',
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: '',
                }}
              >
                LAGOS · ISLAND & MAINLAND
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  display: 'flex',
                  fontFamily: 'Playfair Display, Inter',
                  fontSize: 64,
                  fontWeight: 700,
                  lineHeight: 1.06,
                  color: '#F6F1E7',
                }}
              >
                Your stay, sorted.
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 26,
                  fontWeight: 600,
                  color: '#d4b268',
                }}
              >
                Shortlets, with accountability.
              </div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 18,
                  lineHeight: 1.5,
                  color: 'rgba(248,245,238,0.82)',
                }}
              >
                Lagos shortlet listings, transparent all-in pricing, and host-confirmed booking requests.
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 22,
                borderTop: '1px solid rgba(255,255,255,0.14)',
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#d4b268',
              }}
            >
              <span>TITLE · IDENTITY · AUTHORITY · INSPECTION</span>
              <span style={{ color: '#F6F1E7' }}>hamlet.rest</span>
            </div>
          </div>

          {/* Right hospitality photography showcase */}
          <div
            style={{
              display: 'flex',
              width: 550,
              height: 630,
              position: 'relative',
            }}
          >
            <img
              src={imgSrc}
              alt="HAMLET Lagos shortlet interior"
              width={550}
              height={630}
              style={{
                width: 550,
                height: 630,
                objectFit: 'cover',
              }}
            />
            <div
              style={{
                display: 'flex',
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(90deg, rgba(14,31,59,0.55) 0%, rgba(14,31,59,0.08) 45%, rgba(14,31,59,0.22) 100%)',
              }}
            />
          </div>
        </div>
      ),
      { width: 1200, height: 630, ...(fonts.length > 0 ? { fonts } : {}) },
    );

    return Buffer.from(await response.arrayBuffer());
  };

  try {
    return await renderWithHero(heroDataUrl);
  } catch {
    return renderWithHero(EMBEDDED_FALLBACK_DATA_URL);
  }
}

export type { PropertyOgInput } from './share-card-layout';

/**
 * Dynamic individual property Open Graph preview (`1200 × 630`) for WhatsApp, Facebook, Telegram & X.
 */
export async function renderPropertyOgBuffer(stay: PropertyOgInput): Promise<Buffer> {
  const fonts = loadShareArtworkFonts();
  const primaryUrl = Array.isArray(stay.image_urls) ? stay.image_urls[0] : null;
  const resolvedPhoto = await resolveArtworkPhotoDataUrl(primaryUrl);
  const trust = getStayTrustStatus({
    status: stay.status,
    verification: stay.verification ?? null,
  });
  const guestNightly = getValidPublicGuestNightlyNgn(stay.guest_nightly_ngn) ?? getValidGuestNightlyNgn(stay.nightly_rate);
  const areaLabel = stay.area?.trim() ? `${stay.area.trim()}, Lagos` : 'Lagos, Nigeria';
  const accommodationLabel = formatAccommodationLabel(
    stay.property_type ?? null,
    stay.bedrooms ?? null,
  );
  const bedroomLabel = formatBedroomCountLabel(
    stay.bedrooms ?? null,
    stay.property_type ?? null,
  );
  const bathCount = stay.bathrooms ?? 1;
  const bathText = `${bathCount} ${bathCount === 1 ? 'bath' : 'baths'}`;

  const renderCard = async (photoSrc: string, showFallbackPill: boolean): Promise<Buffer> => {
    const response = new ImageResponse(
      (
        <div
          style={{
            display: 'flex',
            width: 1200,
            height: 630,
            position: 'relative',
            backgroundColor: '#0e1f3b',
            color: '#FFFFFF',
            fontFamily: 'Inter, InterExt',
            overflow: 'hidden',
          }}
        >
          {/* Full-bleed property photograph */}
          <img
            src={photoSrc}
            alt={stay.title}
            width={1200}
            height={630}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: 1200,
              height: 630,
              objectFit: 'cover',
            }}
          />

          {/* Contrast scrim so photography stays central while typography reads crisply */}
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: 0,
              left: 0,
              width: 1200,
              height: 630,
              background:
                'linear-gradient(180deg, rgba(14,31,59,0.72) 0%, rgba(14,31,59,0.16) 42%, rgba(14,31,59,0.88) 82%, rgba(14,31,59,0.96) 100%)',
            }}
          />

          {/* Foreground content */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: 1200,
              height: 630,
              padding: '42px 52px',
              position: 'relative',
            }}
          >
            {/* Top Brand & Verification Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              {renderOgHamletLogo({ light: true, markSize: 46, wordSize: 28 })}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {showFallbackPill && (
                  <div
                    style={{
                      display: 'flex',
                      padding: '7px 14px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(14,31,59,0.82)',
                      border: '1px solid rgba(248,245,238,0.28)',
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#F6F1E7',
                    }}
                  >
                    HAMLET Stay Preview
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    padding: '8px 16px',
                    borderRadius: 999,
                    backgroundColor: trust.verified
                      ? 'rgba(16,185,129,0.22)'
                      : 'rgba(14,31,59,0.82)',
                    border: trust.verified
                      ? '1px solid rgba(110,231,183,0.65)'
                      : '1px solid rgba(217,242,75,0.6)',
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  {trust.badge}
                </div>
              </div>
            </div>

            {/* Bottom Property Details & Price */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 32,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 800 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: '',
                    color: '#E5F477',
                  }}
                >
                  <span>{areaLabel}</span>
                  <span>·</span>
                  <span>{accommodationLabel}</span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    fontFamily: 'Playfair Display, Inter',
                    fontSize: stay.title.length > 44 ? 42 : 50,
                    fontWeight: 700,
                    lineHeight: 1.1,
                    color: '#F6F1E7',
                  }}
                >
                  {stay.title.length > 68 ? `${stay.title.slice(0, 65)}…` : stay.title}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    fontSize: 18,
                    fontWeight: 600,
                    color: 'rgba(248,245,238,0.88)',
                  }}
                >
                  <span>{bedroomLabel}</span>
                  <span>·</span>
                  <span>{bathText}</span>
                  {typeof stay.capacity === 'number' && stay.capacity > 0 && (
                    <>
                      <span>·</span>
                      <span>{`Up to ${stay.capacity} guests`}</span>
                    </>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  padding: '18px 26px',
                  borderRadius: 22,
                  backgroundColor: 'rgba(14,31,59,0.9)',
                  border: '1px solid rgba(217,242,75,0.55)',
                }}
              >
                {guestNightly !== null ? (
                  <>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        textTransform: '',
                        color: '#d4b268',
                      }}
                    >
                      ALL-IN STAY RATE
                    </span>
                    <span
                      style={{
                        fontSize: 34,
                        fontWeight: 700,
                        color: '#FFFFFF',
                        marginTop: 4,
                      }}
                    >
                      {formatNaira(guestNightly)}
                    </span>
                    <span style={{ fontSize: 14, color: 'rgba(248,245,238,0.78)' }}>
                      per night · hamlet.rest
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize: 18, fontWeight: 700, color: '#F6F1E7' }}>
                    View stay on hamlet.rest
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, ...(fonts.length > 0 ? { fonts } : {}) },
    );

    return Buffer.from(await response.arrayBuffer());
  };

  try {
    return await renderCard(resolvedPhoto.dataUrl, resolvedPhoto.isFallback);
  } catch {
    return renderCard(EMBEDDED_FALLBACK_DATA_URL, true);
  }
}

export interface MarketingCardRenderInput {
  stay: PropertyOgInput & { amenities?: string[] | null };
  cardType: MarketingCardType;
  format: MarketingCardFormat;
  theme: MarketingCardTheme;
  targetUrl: string;
  imageIndex?: number;
  showAmenities?: boolean;
  showCapacity?: boolean;
  includeQr?: boolean;
  partnerDisplayName?: string | null;
  dealTerms?: PartnerDealTerms | null;
}

export interface RenderedMarketingCard {
  buffer: Buffer;
  mime: 'image/jpeg' | 'image/png';
  /** Which painter drew it: the fast native one, or the slower `next/og` fallback. */
  renderer: 'native' | 'next-og';
}

/**
 * Draws a flyer natively: Satori lays it out (about 30 ms) and the native resvg rasteriser paints it
 * (several times faster than the WebAssembly one inside `next/og`). JPEG output skips the slow PNG
 * encoder and is about a fifth of the size, so the download and the WhatsApp send are quicker too.
 * Returns null when the native modules are unavailable so the caller can fall back.
 */
async function renderMarketingCardNative(
  element: React.ReactElement,
  width: number,
  height: number,
  fonts: SatoriFont[],
  output: 'jpeg' | 'png',
): Promise<RenderedMarketingCard | null> {
  try {
    const [{ default: satori }, { Resvg }] = await Promise.all([
      import('satori'),
      import('@resvg/resvg-js'),
    ]);
    const svg = await satori(element, {
      width,
      height,
      fonts: fonts as unknown as Parameters<typeof satori>[1]['fonts'],
    });
    const rendered = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render();
    const sharpRaw =
      output === 'jpeg'
        ? (getOptionalSharp() as unknown as RawSharpFactory | null)
        : null;
    if (sharpRaw) {
      const buffer = await sharpRaw(Buffer.from(rendered.pixels), {
        raw: { width: rendered.width, height: rendered.height, channels: 4 },
      })
        .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
        .toBuffer();
      return { buffer, mime: 'image/jpeg', renderer: 'native' };
    }
    return { buffer: Buffer.from(rendered.asPng()), mime: 'image/png', renderer: 'native' };
  } catch {
    return null;
  }
}

/**
 * Generates high-resolution downloadable Guest-Facing or Partner Opportunity cards
 * across Social (`1200×630`), Portrait (`1080×1350`), and Story/Status (`1080×1920`).
 * `output: 'jpeg'` is the fast path used for downloads and sharing.
 */
export async function renderMarketingCard(
  input: MarketingCardRenderInput,
  output: 'jpeg' | 'png' = 'png',
): Promise<RenderedMarketingCard> {
  const fonts = loadShareArtworkFonts();
  const spec = getMarketingFormatSpec(input.format);
  const images = Array.isArray(input.stay.image_urls) ? input.stay.image_urls : [];
  const safeIndex =
    images.length > 0
      ? Math.max(0, Math.min(images.length - 1, Math.trunc(input.imageIndex ?? 0)))
      : 0;
  const chosenImage = images[safeIndex] ?? null;
  // The photo (cached after the first fetch) and the QR code are independent: resolve them together.
  const [{ dataUrl: initialPhotoDataUrl }, qrDataUrl] = await Promise.all([
    resolveArtworkPhotoDataUrl(chosenImage),
    input.includeQr !== false
      ? generateQrCodeDataUrl(input.targetUrl, { size: 320, margin: 4 })
      : Promise.resolve(null),
  ]);

  const renderWithPhoto = async (photoDataUrl: string): Promise<RenderedMarketingCard> => {
    const element = buildMarketingCardElement(input, photoDataUrl, qrDataUrl);
    const native = await renderMarketingCardNative(element, spec.width, spec.height, fonts, output);
    if (native) return native;
    const response = new ImageResponse(element, {
      width: spec.width,
      height: spec.height,
      ...(fonts.length > 0 ? { fonts } : {}),
    });
    return { buffer: Buffer.from(await response.arrayBuffer()), mime: 'image/png', renderer: 'next-og' };
  };

  try {
    return await renderWithPhoto(initialPhotoDataUrl);
  } catch {
    return renderWithPhoto(EMBEDDED_FALLBACK_DATA_URL);
  }
}

/** PNG flyer, for callers that need lossless output. */
export async function renderMarketingCardBuffer(
  input: MarketingCardRenderInput,
): Promise<Buffer> {
  return (await renderMarketingCard(input, 'png')).buffer;
}

/**
 * Branded printable HAMLET QR placard (`1080 × 1350`) with untouched quiet zone.
 */
export async function renderBrandedQrPlacardBuffer(input: {
  title: string;
  area?: string | null;
  targetUrl: string;
}): Promise<Buffer> {
  const fonts = loadShareArtworkFonts();
  const qrDataUrl = await generateQrCodeDataUrl(input.targetUrl, {
    size: 680,
    margin: 4,
  });
  const areaLabel = input.area?.trim() ? `${input.area.trim()}, Lagos` : 'Lagos, Nigeria';

  const response = new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 1080,
          height: 1350,
          padding: '72px 80px',
          backgroundColor: '#0e1f3b',
          color: '#F6F1E7',
          fontFamily: 'Inter, InterExt',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          {renderOgHamletLogo({ light: true, markSize: 56, wordSize: 34 })}
          <span
            style={{
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '0.14em',
              textTransform: '',
              color: '#d4b268',
            }}
          >
            {`LAGOS SHORTLET LISTING · ${areaLabel}`}
          </span>
        </div>

        {/* Untouched pure-white QR card with wide ISO quiet zone */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 36,
            borderRadius: 36,
            backgroundColor: '#FFFFFF',
            border: '3px solid #d4b268',
          }}
        >
          <img
            src={qrDataUrl}
            alt={`QR code for ${input.title}`}
            width={640}
            height={640}
            style={{ width: 640, height: 640 }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <div
            style={{
              display: 'flex',
              fontFamily: 'Playfair Display, Inter',
              fontSize: 42,
              fontWeight: 700,
              color: '#F6F1E7',
              textAlign: 'center',
            }}
          >
            {input.title.length > 56 ? `${input.title.slice(0, 53)}…` : input.title}
          </div>
          <div style={{ display: 'flex', fontSize: 20, color: 'rgba(248,245,238,0.82)' }}>
            Scan with your phone camera to view photos, pricing & request dates on hamlet.rest
          </div>
          <div style={{ display: 'flex', fontSize: 16, fontWeight: 700, color: '#d4b268' }}>
            Your stay, sorted.
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, ...(fonts.length > 0 ? { fonts } : {}) },
  );

  return Buffer.from(await response.arrayBuffer());
}
