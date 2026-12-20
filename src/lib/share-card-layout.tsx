import React from 'react';
import {
  formatAccommodationLabel,
  formatBedroomCountLabel,
  getStayTrustStatus,
  getValidPublicGuestNightlyNgn,
} from './discovery';
import { formatNaira } from './pricing';
import {
  getMarketingFormatSpec,
  type MarketingCardFormat,
  type MarketingCardTheme,
  type MarketingCardType,
  type PartnerDealTerms,
} from './share-engine';

/**
 * Flyer layout shared by the server (rendered to PNG with Satori) and the browser (live preview).
 * It is plain React with inline styles in the flexbox subset Satori supports, so both render the
 * same artwork. Keep it free of Node-only imports.
 */

export interface PropertyOgInput {
  id: string;
  title: string;
  area?: string | null;
  property_type?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  capacity?: number | null;
  /** Guest-facing price from HAMLET's redacted public listing view. */
  guest_nightly_ngn?: number | string | null;
  image_urls?: string[] | null;
  status: string;
  verification?: Record<string, string> | null;
  /** Partner-provider inventory must not inherit HAMLET's approved/verified badge semantics. */
  listingSource?: 'hamlet' | 'rayprop';
}

export interface MarketingCardLayoutInput {
  stay: PropertyOgInput & { amenities?: string[] | null };
  cardType: MarketingCardType;
  format: MarketingCardFormat;
  theme: MarketingCardTheme;
  showAmenities?: boolean;
  showCapacity?: boolean;
  partnerDisplayName?: string | null;
  dealTerms?: PartnerDealTerms | null;
  /** Preview only: which portrait/story bottom layout to draw. */
  bottomVariant?: 'a' | 'b' | 'c';
}

export function renderOgHamletLogo({
  light = true,
  markSize = 44,
  wordSize = 28,
}: {
  light?: boolean;
  markSize?: number;
  wordSize?: number;
}) {
  const stemFill = light ? '#FFFFFF' : '#0e1f3b';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <svg width={markSize} height={markSize} viewBox="0 0 64 64" fill="none">
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#0e1f3b" />
        <g transform="translate(5.12 5.12) scale(0.84)">
          <path
            d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z"
            fill="#FFFFFF"
          />
          <path
            d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z"
            fill="#FFFFFF"
          />
          <path
            d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z"
            fill="#d4b268"
          />
        </g>
      </svg>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          fontFamily: 'Playfair Display, Inter',
          fontWeight: 700,
          fontSize: wordSize,
          letterSpacing: '0.06em',
          color: stemFill,
        }}
      >
        <span>HAMLET</span>
        <span style={{ color: '#d4b268' }}>.</span>
      </div>
    </div>
  );
}

/**
 * Builds the flyer element for the given format. `photoDataUrl` and `qrDataUrl` are ready-to-use image sources.
 *
 * The flyer follows the website property card: one full-bleed photo with the details laid over it
 * (location, title, a bed | bath | guests strip, price, "Reserve" call to action), made bigger and
 * bolder so it stands out in a feed. Themes change the palette: Midnight and Lagos Dusk fade the
 * photo into a dark field, Warm Ivory floats a light card over the photo.
 */
export function buildMarketingCardElement(
  input: MarketingCardLayoutInput,
  photoDataUrl: string,
  qrDataUrl: string | null,
): React.ReactElement {
  const spec = getMarketingFormatSpec(input.format);
  // Same figure the website card shows: the all-in guest rate from the public view. The owner's
  // private rate is never used, so the flyer cannot drift from the website.
  const guestNightly = getValidPublicGuestNightlyNgn(input.stay.guest_nightly_ngn);
  const areaLabel = input.stay.area?.trim()
    ? `${input.stay.area.trim()}, Lagos`
    : 'Lagos, Nigeria';
  const accommodationLabel = formatAccommodationLabel(
    input.stay.property_type ?? null,
    input.stay.bedrooms ?? null,
  );
  const bedroomLabel = formatBedroomCountLabel(
    input.stay.bedrooms ?? null,
    input.stay.property_type ?? null,
  );
  const bathCount = input.stay.bathrooms ?? 1;
  const bathText = `${bathCount} ${bathCount === 1 ? 'bath' : 'baths'}`;
  const listingBadge = input.stay.listingSource === 'rayprop'
    ? 'HAMLET'
    : getStayTrustStatus({
        status: input.stay.status,
        verification: input.stay.verification ?? null,
      }).badge;

  const amenities =
    input.showAmenities !== false && Array.isArray(input.stay.amenities)
      ? input.stay.amenities.filter(Boolean).slice(0, 3)
      : [];

  // Strict financial accuracy & privacy guard:
  // Guest-facing cards NEVER show partner earnings.
  // Partner opportunity cards show earnings ONLY when `dealTerms.authorised === true`
  // and `estimated_per_night_ngn > 0`.
  const isPartnerCard = input.cardType === 'partner';
  const authorisedEarningNgn =
    isPartnerCard &&
    input.dealTerms?.authorised === true &&
    typeof input.dealTerms.estimated_per_night_ngn === 'number' &&
    input.dealTerms.estimated_per_night_ngn > 0
      ? Math.round(input.dealTerms.estimated_per_night_ngn)
      : null;

  const isLight = input.theme === 'ivory';
  const shade = input.theme === 'lagoon' ? '31,43,36' : '14,31,59';
  const ink = '#0e1f3b';
  const gold = '#d4b268';
  const textPrimary = isLight ? ink : '#FFFFFF';
  const textMuted = isLight ? '#5B655A' : 'rgba(255,255,255,0.8)';
  const accent = isLight ? '#8a6a1f' : input.theme === 'lagoon' ? '#E5F477' : gold;
  const hairline = isLight ? 'rgba(14,31,59,0.16)' : 'rgba(255,255,255,0.28)';
  const chipBg = isLight ? 'rgba(14,31,59,0.06)' : 'rgba(255,255,255,0.12)';
  const ctaBg = input.theme === 'lagoon' ? '#E5F477' : gold;

  const isSocial = input.format === 'social';
  const isStory = input.format === 'story';
  // One size scale per format keeps every proportion the same from the wide link card to the story.
  const k = isSocial ? 0.78 : isStory ? 1.12 : 1;
  const px = (n: number) => Math.round(n * k);

  const titleText =
    input.stay.title.length > 64 ? `${input.stay.title.slice(0, 61)}…` : input.stay.title;
  const titleSize = px(input.stay.title.length > 40 ? 52 : 62);
  const qrSize = px(isStory ? 170 : 150);
  const showCapacity =
    input.showCapacity !== false &&
    typeof input.stay.capacity === 'number' &&
    input.stay.capacity > 0;
  const facts = [
    bedroomLabel,
    bathText,
    ...(showCapacity ? [`Up to ${input.stay.capacity} guests`] : []),
  ];

  const badgeText = isPartnerCard ? 'PARTNER BRIEF' : listingBadge;
  const ctaText = isPartnerCard ? 'Introduce a guest' : 'Reserve now';
  const scanText = isPartnerCard ? 'SCAN TO INTRODUCE' : 'SCAN TO RESERVE';

  const badge = (
    <div
      style={{
        display: 'flex',
        padding: `${px(11)}px ${px(22)}px`,
        borderRadius: 999,
        backgroundColor: 'rgba(14,31,59,0.9)',
        border: `2px solid ${gold}`,
        color: '#FFFFFF',
        fontSize: px(19),
        fontWeight: 700,
        letterSpacing: '0.06em',
      }}
    >
      {badgeText}
    </div>
  );

  const priceBlock = (size: number) =>
    guestNightly !== null ? (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: px(17), fontWeight: 700, letterSpacing: '0.1em', color: accent }}>ALL-IN STAY RATE</span>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: px(8) }}>
          <span style={{ fontSize: px(size), fontWeight: 700, lineHeight: 1.05, color: textPrimary }}>{formatNaira(guestNightly)}</span>
          <span style={{ fontSize: px(24), fontWeight: 600, color: textMuted }}>/ night</span>
        </div>
      </div>
    ) : (
      <span style={{ fontSize: px(24), fontWeight: 700, color: accent }}>{listingBadge}</span>
    );
  const ctaPill = (
    <div style={{ display: 'flex', alignItems: 'center', gap: px(12), padding: `${px(18)}px ${px(34)}px`, borderRadius: 999, backgroundColor: ctaBg, color: ink, fontSize: px(28), fontWeight: 700 }}>
      <span>{ctaText}</span>
      <svg width={px(28)} height={px(28)} viewBox="0 0 24 24" fill="none">
        <path d="M5 12h13M13 6l6 6-6 6" stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
  const qrTile = (size: number, withLabel: boolean) =>
    qrDataUrl ? (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: px(6) }}>
        <div style={{ display: 'flex', padding: px(8), borderRadius: px(18), backgroundColor: '#FFFFFF', border: `3px solid ${gold}` }}>
          <img src={qrDataUrl} alt="Scan QR code" width={px(size)} height={px(size)} style={{ width: px(size), height: px(size), borderRadius: px(10) }} />
        </div>
        {withLabel && <span style={{ fontSize: px(14), fontWeight: 700, letterSpacing: '0.08em', color: accent }}>{scanText}</span>}
      </div>
    ) : null;
  const tagline = (
    <span style={{ fontSize: px(20), fontWeight: 600, color: textMuted }}>hamlet.rest · Your stay, sorted.</span>
  );
  const tallBottom = (variant: 'a' | 'b' | 'c') => {
    if (variant === 'a') {
      // Price left, button right. Footer line: tagline left, a small QR at the right.
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: px(20) }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: px(20) }}>
            {priceBlock(70)}
            {ctaPill}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {tagline}
            {qrDataUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: px(12) }}>
                <span style={{ fontSize: px(15), fontWeight: 700, letterSpacing: '0.08em', color: accent }}>{scanText}</span>
                {qrTile(84, false)}
              </div>
            )}
          </div>
        </div>
      );
    }
    if (variant === 'b') {
      // One row: price, button, QR.
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: px(14) }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: px(18) }}>
            {priceBlock(62)}
            {ctaPill}
            {qrTile(104, true)}
          </div>
          {tagline}
        </div>
      );
    }
    // c: a glass booking bar holding price and button; tagline and QR beneath.
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: px(18) }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: px(20),
            padding: `${px(20)}px ${px(26)}px`,
            borderRadius: px(30),
            backgroundColor: 'rgba(255,255,255,0.1)',
            border: `1px solid ${hairline}`,
          }}
        >
          {priceBlock(66)}
          {ctaPill}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {tagline}
          {qrDataUrl && (
            <div style={{ display: 'flex', alignItems: 'center', gap: px(12) }}>
              <span style={{ fontSize: px(15), fontWeight: 700, letterSpacing: '0.08em', color: accent }}>{scanText}</span>
              {qrTile(84, false)}
            </div>
          )}
        </div>
      </div>
    );
  };

  const legacyBottom = (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: px(24) }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: px(12) }}>
          {guestNightly !== null ? (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: px(17), fontWeight: 700, letterSpacing: '0.1em', color: accent }}>
                ALL-IN STAY RATE
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: px(10) }}>
                <span style={{ fontSize: px(76), fontWeight: 700, lineHeight: 1.05, color: textPrimary }}>
                  {formatNaira(guestNightly)}
                </span>
                <span style={{ fontSize: px(26), fontWeight: 600, color: textMuted }}>/ night</span>
              </div>
            </div>
          ) : (
            <span style={{ fontSize: px(24), fontWeight: 700, color: accent }}>{listingBadge}</span>
          )}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              alignSelf: 'flex-start',
              gap: px(12),
              padding: `${px(15)}px ${px(30)}px`,
              borderRadius: 999,
              backgroundColor: ctaBg,
              color: ink,
              fontSize: px(26),
              fontWeight: 700,
            }}
          >
            <span>{ctaText}</span>
            <svg width={px(26)} height={px(26)} viewBox="0 0 24 24" fill="none">
              <path d="M5 12h13M13 6l6 6-6 6" stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span style={{ fontSize: px(18), fontWeight: 600, color: textMuted }}>
            hamlet.rest · Your stay, sorted.
          </span>
        </div>

        {qrDataUrl && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: px(8) }}>
            <div
              style={{
                display: 'flex',
                padding: px(10),
                borderRadius: px(22),
                backgroundColor: '#FFFFFF',
                border: `3px solid ${gold}`,
              }}
            >
              <img
                src={qrDataUrl}
                alt="Scan QR code"
                width={qrSize}
                height={qrSize}
                style={{ width: qrSize, height: qrSize, borderRadius: px(12) }}
              />
            </div>
            <span style={{ fontSize: px(15), fontWeight: 700, letterSpacing: '0.08em', color: accent }}>
              {scanText}
            </span>
          </div>
        )}
      </div>
    </>
  );

  const details = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: px(18) }}>
      {isSocial && renderOgHamletLogo({ light: !isLight, markSize: 38, wordSize: 24 })}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <span
          style={{
            display: 'flex',
            fontSize: px(22),
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: accent,
          }}
        >
          {`${areaLabel} · ${accommodationLabel}`}
        </span>
        {input.partnerDisplayName && (
          <span style={{ display: 'flex', fontSize: px(20), fontWeight: 600, color: textMuted }}>
            {`by ${input.partnerDisplayName}`}
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          fontFamily: 'Playfair Display, Inter',
          fontSize: titleSize,
          fontWeight: 700,
          lineHeight: 1.08,
          color: textPrimary,
        }}
      >
        {titleText}
      </div>

      {/* Bed | bath | guests strip, as on the website card */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          borderTop: `1px solid ${hairline}`,
          borderBottom: `1px solid ${hairline}`,
          padding: `${px(16)}px 0`,
        }}
      >
        {facts.map((fact, index) => (
          <div
            key={fact}
            style={{
              display: 'flex',
              flex: 1,
              justifyContent: 'center',
              fontSize: px(24),
              fontWeight: 600,
              color: textPrimary,
              borderLeft: index === 0 ? 'none' : `1px solid ${hairline}`,
            }}
          >
            {fact}
          </div>
        ))}
      </div>

      {amenities.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: px(10) }}>
          {amenities.map(item => (
            <span
              key={item}
              style={{
                display: 'flex',
                padding: `${px(8)}px ${px(18)}px`,
                borderRadius: 999,
                backgroundColor: chipBg,
                border: `1px solid ${hairline}`,
                fontSize: px(19),
                fontWeight: 600,
                color: textPrimary,
              }}
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {isPartnerCard && authorisedEarningNgn !== null && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: `${px(16)}px ${px(22)}px`,
            borderRadius: px(20),
            backgroundColor: isLight ? '#EDE9DC' : 'rgba(212,178,104,0.18)',
            border: `1px solid ${hairline}`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: px(17), fontWeight: 700, letterSpacing: '0.08em', color: accent }}>
              Authorised Partner Opportunity
            </span>
            <span style={{ fontSize: px(30), fontWeight: 700, color: textPrimary }}>
              {`${formatNaira(authorisedEarningNgn)} / night`}
            </span>
          </div>
          <span style={{ fontSize: px(15), color: textMuted }}>
            {`${input.dealTerms?.basis_label || 'Authorised deal terms'} · Estimated earning opportunity on completed stays, not a confirmed payout.`}
          </span>
        </div>
      )}

      {isSocial || !input.bottomVariant ? (
        legacyBottom
      ) : (
        tallBottom(input.bottomVariant)
      )}
    </div>
  );

  // Where the details sit over the photo.
  const gap = isLight ? 32 : 0;
  const panelStyle: React.CSSProperties = isSocial
    ? isLight
      ? { left: 28, top: 28, bottom: 28, width: 640, borderRadius: 30, padding: '30px 34px' }
      : {
          left: 0,
          top: 0,
          bottom: 0,
          width: 740,
          padding: '34px 44px 34px 44px',
          justifyContent: 'center',
          backgroundImage: `linear-gradient(90deg, rgba(${shade},0.97) 0%, rgba(${shade},0.92) 70%, rgba(${shade},0) 100%)`,
        }
    : isLight
      ? { left: gap, right: gap, bottom: gap, borderRadius: 40, padding: `${px(40)}px ${px(44)}px` }
      : {
          left: 0,
          right: 0,
          bottom: 0,
          padding: `${px(230)}px ${px(52)}px ${px(48)}px ${px(52)}px`,
          backgroundImage: `linear-gradient(180deg, rgba(${shade},0) 0%, rgba(${shade},0.78) 30%, rgba(${shade},0.97) 62%, rgba(${shade},1) 100%)`,
        };

  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: spec.width,
        height: spec.height,
        backgroundColor: `rgb(${shade})`,
        color: textPrimary,
        fontFamily: 'Inter, InterExt',
        overflow: 'hidden',
      }}
    >
      <img
        src={photoDataUrl}
        alt={input.stay.title}
        width={spec.width}
        height={spec.height}
        style={{ position: 'absolute', top: 0, left: 0, width: spec.width, height: spec.height, objectFit: 'cover' }}
      />

      {/* Top fade so the logo and badge always read on bright photos */}
      {!isSocial && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 0,
            left: 0,
            width: spec.width,
            height: px(260),
            backgroundImage: 'linear-gradient(180deg, rgba(8,19,13,0.62) 0%, rgba(8,19,13,0) 100%)',
          }}
        />
      )}

      {isSocial ? (
        <div style={{ display: 'flex', position: 'absolute', top: 24, right: 24 }}>{badge}</div>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'absolute',
            top: px(40),
            left: px(44),
            right: px(44),
          }}
        >
          <div
            style={{
              display: 'flex',
              padding: `${px(10)}px ${px(20)}px`,
              borderRadius: 999,
              backgroundColor: 'rgba(14,31,59,0.9)',
              border: `2px solid ${gold}`,
            }}
          >
            {renderOgHamletLogo({ light: true, markSize: px(40), wordSize: px(26) })}
          </div>
          {badge}
        </div>
      )}

      {/* Ivory card: a plain darkening of the photo behind it lifts it off the picture. A blurred drop shadow looks the same but made the flyer take over a second longer to draw. */}
      {isLight && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            ...(isSocial
              ? { top: 0, left: 0, bottom: 0, width: 760, backgroundImage: 'linear-gradient(90deg, rgba(8,19,13,0.55) 0%, rgba(8,19,13,0) 100%)' }
              : { left: 0, right: 0, bottom: 0, height: Math.round(spec.height * 0.55), backgroundImage: 'linear-gradient(180deg, rgba(8,19,13,0) 0%, rgba(8,19,13,0.6) 100%)' }),
          }}
        />
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          position: 'absolute',
          ...(isLight ? { backgroundColor: '#F6F1E7' } : {}),
          ...panelStyle,
        }}
      >
        {details}
      </div>
    </div>
  );
}
