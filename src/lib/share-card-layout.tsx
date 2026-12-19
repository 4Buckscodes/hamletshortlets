import React from 'react';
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
  nightly_rate?: number | string | null;
  /** Guest-facing price from the public view; preferred over the private owner rate. */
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

/** Builds the flyer element for the given format. `photoDataUrl` and `qrDataUrl` are ready-to-use image sources. */
export function buildMarketingCardElement(
  input: MarketingCardLayoutInput,
  photoDataUrl: string,
  qrDataUrl: string | null,
): React.ReactElement {
  const spec = getMarketingFormatSpec(input.format);
  const guestNightly =
    getValidPublicGuestNightlyNgn(input.stay.guest_nightly_ngn) ??
    getValidGuestNightlyNgn(input.stay.nightly_rate);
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
    ? 'RayProp partner listing'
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

  const isLightTheme = input.theme === 'ivory';
  const bg = isLightTheme ? '#F6F1E7' : input.theme === 'lagoon' ? '#1F2B24' : '#0e1f3b';
  const panelBg = isLightTheme ? '#FFFFFF' : 'rgba(255,255,255,0.06)';
  const panelBorder = isLightTheme ? '#D9DDCF' : 'rgba(217,242,75,0.42)';
  const textPrimary = isLightTheme ? '#0e1f3b' : '#F6F1E7';
  const textMuted = isLightTheme ? '#5B655A' : 'rgba(248,245,238,0.78)';
  const accent = isLightTheme ? '#4C5916' : '#E5F477';


  if (input.format === 'social') {
    return (
          <div
            style={{
              display: 'flex',
              width: 1200,
              height: 630,
              backgroundColor: bg,
              color: textPrimary,
              fontFamily: 'Inter, InterExt',
              overflow: 'hidden',
            }}
          >
            {/* Left Hero Photo */}
            <div style={{ display: 'flex', width: 540, height: 630, position: 'relative' }}>
              <img
                src={photoDataUrl}
                alt={input.stay.title}
                width={540}
                height={630}
                style={{ width: 540, height: 630, objectFit: 'cover' }}
              />
              <div
                style={{
                  display: 'flex',
                  position: 'absolute',
                  top: 24,
                  left: 24,
                  padding: '7px 14px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(14,31,59,0.88)',
                  border: '1px solid rgba(217,242,75,0.6)',
                  color: '#FFFFFF',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {isPartnerCard ? 'PARTNER OPPORTUNITY' : listingBadge}
              </div>
            </div>

            {/* Right Editorial Info Panel */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                width: 660,
                height: 630,
                padding: '38px 44px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                {renderOgHamletLogo({ light: !isLightTheme, markSize: 40, wordSize: 24 })}
                {input.partnerDisplayName && (
                  <div
                    style={{
                      display: 'flex',
                      padding: '6px 14px',
                      borderRadius: 999,
                      backgroundColor: panelBg,
                      border: `1px solid ${panelBorder}`,
                      fontSize: 13,
                      fontWeight: 600,
                      color: textPrimary,
                    }}
                  >
                    {`by ${input.partnerDisplayName}`}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    fontSize: 13,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: '',
                    color: accent,
                  }}
                >
                  {`${areaLabel} · ${accommodationLabel}`}
                </div>

                <div
                  style={{
                    display: 'flex',
                    fontFamily: 'Playfair Display, Inter',
                    fontSize: input.stay.title.length > 42 ? 34 : 40,
                    fontWeight: 700,
                    lineHeight: 1.12,
                    color: textPrimary,
                  }}
                >
                  {input.stay.title.length > 64
                    ? `${input.stay.title.slice(0, 61)}…`
                    : input.stay.title}
                </div>

                <div style={{ display: 'flex', gap: 12, fontSize: 16, fontWeight: 600, color: textMuted }}>
                  <span>{bedroomLabel}</span>
                  <span>·</span>
                  <span>{bathText}</span>
                  {input.showCapacity !== false &&
                    typeof input.stay.capacity === 'number' &&
                    input.stay.capacity > 0 && (
                      <>
                        <span>·</span>
                        <span>{`Up to ${input.stay.capacity} guests`}</span>
                      </>
                    )}
                </div>

                {amenities.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {amenities.map(item => (
                      <span
                        key={item}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 999,
                          backgroundColor: panelBg,
                          border: `1px solid ${panelBorder}`,
                          fontSize: 13,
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
                      gap: 3,
                      marginTop: 6,
                      padding: '12px 16px',
                      borderRadius: 16,
                      backgroundColor: isLightTheme ? '#EDE9DC' : 'rgba(217,242,75,0.14)',
                      border: `1px solid ${panelBorder}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: accent, textTransform: '' }}>
                        Est. Partner Opportunity
                      </span>
                      <span style={{ fontSize: 22, fontWeight: 700, color: textPrimary }}>
                        {`${formatNaira(authorisedEarningNgn)} / night`}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: textMuted }}>
                      {`${input.dealTerms?.basis_label || 'Authorised deal'} · Estimated on completed stays, not a confirmed payout.`}
                    </span>
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 16,
                  borderTop: `1px solid ${panelBorder}`,
                  gap: 16,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: accent, textTransform: '' }}>
                    {guestNightly !== null ? 'ALL-IN STAY RATE' : listingBadge}
                  </span>
                  {guestNightly !== null && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontSize: 28, fontWeight: 700, color: textPrimary }}>
                        {formatNaira(guestNightly)}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 400, color: textMuted }}>
                        / night
                      </span>
                    </div>
                  )}
                  <span style={{ fontSize: 13, fontWeight: 600, color: textMuted, marginTop: 2 }}>
                    {isPartnerCard
                      ? 'Enquire or introduce a guest on hamlet.rest'
                      : 'Request dates on hamlet.rest · Your stay, sorted.'}
                  </span>
                </div>

                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="Scan property QR"
                    width={108}
                    height={108}
                    style={{
                      width: 108,
                      height: 108,
                      borderRadius: 12,
                      border: `1px solid ${panelBorder}`,
                    }}
                  />
                )}
              </div>
            </div>
          </div>
    );
  }

    // Portrait (`1080 × 1350`) and Story/Status (`1080 × 1920`) vertical layouts
    const isStory = input.format === 'story';
    const photoHeight = isStory ? 960 : 660;
    const qrSize = isStory ? 168 : 136;

  return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: spec.width,
            height: spec.height,
            backgroundColor: bg,
            color: textPrimary,
            fontFamily: 'Inter, InterExt',
            overflow: 'hidden',
          }}
        >
          {/* Top Photo Frame */}
          <div
            style={{
              display: 'flex',
              width: spec.width,
              height: photoHeight,
              position: 'relative',
              padding: isLightTheme ? '28px 28px 0 28px' : 0,
            }}
          >
            <img
              src={photoDataUrl}
              alt={input.stay.title}
              width={isLightTheme ? spec.width - 56 : spec.width}
              height={isLightTheme ? photoHeight - 28 : photoHeight}
              style={{
                width: isLightTheme ? spec.width - 56 : spec.width,
                height: isLightTheme ? photoHeight - 28 : photoHeight,
                objectFit: 'cover',
                borderRadius: isLightTheme ? 28 : 0,
              }}
            />

            {/* Top Floating Brand Pill */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'absolute',
                top: isLightTheme ? 52 : 36,
                left: isLightTheme ? 52 : 42,
                right: isLightTheme ? 52 : 42,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  padding: '10px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(14,31,59,0.88)',
                  border: '1px solid rgba(217,242,75,0.5)',
                }}
              >
                {renderOgHamletLogo({ light: true, markSize: 38, wordSize: 24 })}
              </div>

              <div
                style={{
                  display: 'flex',
                  padding: '10px 20px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(14,31,59,0.88)',
                  border: '1px solid rgba(217,242,75,0.65)',
                  color: '#EEF8B8',
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                }}
              >
                {isPartnerCard ? 'PARTNER BRIEF' : listingBadge}
              </div>
            </div>
          </div>

          {/* Editorial Body */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              flex: 1,
              padding: isStory ? '46px 56px 54px 56px' : '36px 50px 42px 50px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: isStory ? 18 : 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span
                  style={{
                    fontSize: 17,
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: '',
                    color: accent,
                  }}
                >
                  {`${areaLabel} · ${accommodationLabel}`}
                </span>
                {input.partnerDisplayName && (
                  <span style={{ fontSize: 16, fontWeight: 600, color: textMuted }}>
                    {`by ${input.partnerDisplayName}`}
                  </span>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  fontFamily: 'Playfair Display, Inter',
                  fontSize: isStory ? 54 : 46,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  color: textPrimary,
                }}
              >
                {input.stay.title.length > 64
                  ? `${input.stay.title.slice(0, 61)}…`
                  : input.stay.title}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  fontSize: 21,
                  fontWeight: 600,
                  color: textMuted,
                }}
              >
                <span>{bedroomLabel}</span>
                <span>·</span>
                <span>{bathText}</span>
                {input.showCapacity !== false &&
                  typeof input.stay.capacity === 'number' &&
                  input.stay.capacity > 0 && (
                    <>
                      <span>·</span>
                      <span>{`Up to ${input.stay.capacity} guests`}</span>
                    </>
                  )}
              </div>

              {amenities.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
                  {amenities.map(item => (
                    <span
                      key={item}
                      style={{
                        padding: '8px 18px',
                        borderRadius: 999,
                        backgroundColor: panelBg,
                        border: `1px solid ${panelBorder}`,
                        fontSize: 17,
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
                    marginTop: isStory ? 14 : 8,
                    padding: '18px 24px',
                    borderRadius: 22,
                    backgroundColor: isLightTheme ? '#EDE9DC' : 'rgba(217,242,75,0.14)',
                    border: `1px solid ${panelBorder}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: '',
                        color: accent,
                      }}
                    >
                      Authorised Partner Opportunity
                    </span>
                    <span style={{ fontSize: 30, fontWeight: 700, color: textPrimary }}>
                      {`${formatNaira(authorisedEarningNgn)} / night`}
                    </span>
                  </div>
                  <span style={{ fontSize: 15, color: textMuted }}>
                    {`${input.dealTerms?.basis_label || 'Authorised deal terms'} · Estimated earning opportunity on completed stays, not a confirmed payout.`}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Pricing + Scannable QR Call-to-Action */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 24,
                borderTop: `1px solid ${panelBorder}`,
                gap: 24,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: '',
                    color: accent,
                  }}
                >
                  {guestNightly !== null ? 'ALL-IN STAY RATE' : listingBadge}
                </span>
                {guestNightly !== null && (
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span style={{ fontSize: 44, fontWeight: 700, color: textPrimary }}>
                      {formatNaira(guestNightly)}
                    </span>
                    <span style={{ fontSize: 20, color: textMuted }}>/ night</span>
                  </div>
                )}
                <span style={{ fontSize: 18, fontWeight: 600, color: textMuted }}>
                  {isPartnerCard
                    ? 'Scan or open link to introduce your guest on hamlet.rest'
                    : 'Scan or visit hamlet.rest to view stay & request dates'}
                </span>
              </div>

              {qrDataUrl && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <img
                    src={qrDataUrl}
                    alt="Scan QR code"
                    width={qrSize}
                    height={qrSize}
                    style={{
                      width: qrSize,
                      height: qrSize,
                      borderRadius: 16,
                      border: `2px solid ${panelBorder}`,
                    }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 700, color: accent }}>
                    SCAN TO OPEN
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
  );
}
