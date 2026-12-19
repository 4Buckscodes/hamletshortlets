import '@/components/ui/hamlet-detail.css';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, Bath, BedDouble, Check, MapPin, Users } from 'lucide-react';
import { getPublicSupabase } from '@/lib/supabase-public';
import {
  formatAccommodationLabel,
  formatBedroomCountLabel,
  getStayTrustStatus,
  getValidPublicGuestNightlyNgn,
} from '@/lib/discovery';
import { HAMLET_DOMESTIC_MARKUP_RATE, formatNaira } from '@/lib/pricing';
import { buildPropertyPreviewVersion } from '@/lib/share-engine';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  PUBLIC_VIEW_SELECT,
  probePropertyWayfinderMeta,
  toPublicStayRecord,
} from '@/lib/next-supabase';
import {
  buildNextCanonicalUrl,
  buildPropertyDetailSchema,
  HAMLET_BRAND,
  HAMLET_CANONICAL_ORIGIN,
} from '@/lib/structured-data';
import { SiteHeader, SiteFooter, StayNightlyPrice } from '@/components/site/SiteShell';
import { StayGallery } from './stay-gallery';
import BookingRequestForm from './booking-request-form';
import { StayVideo } from '@/components/site/StayVideo';
import { toTourVideo } from '@/lib/tourVideo';
import { buildStayRedirectPath, isValidStayRef, type StaySearchParams } from '@/lib/stayRoutes';
import { PartnerPropertyDetailBar } from '@/components/share/PartnerShareActions';
import { PropertyEnquiryCard } from '@/components/share/PropertyEnquiryCard';

type Props = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<StaySearchParams>;
};

type RayPropStayDetail = {
  id?: string;
  unique_listing_id?: string;
  title?: string;
  city?: string;
  state?: string;
  neighborhood?: string;
  property_category?: string;
  bedrooms?: number;
  bathrooms?: number;
  max_guests?: number;
  price_per_night?: number;
  currency?: string;
  minimum_stay?: number;
  check_in_time?: string;
  check_out_time?: string;
  amenities?: string[];
  house_rules?: string[];
  listing_images?: Array<{ image_url?: string; is_primary?: boolean }>;
};

async function getRayPropStayDetail(listingId: string): Promise<RayPropStayDetail | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return null;

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      body: JSON.stringify({
        listing_id: listingId,
        state: undefined,
        city: undefined,
        neighborhood: undefined,
        bedrooms: undefined,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload?.ok || !(payload?.environment === 'sandbox' || payload?.environment === 'live') || !Array.isArray(payload.data)) return null;
    return (payload.data as RayPropStayDetail[]).find(item =>
      item.id === listingId || item.unique_listing_id === listingId,
    ) ?? null;
  } catch {
    return null;
  }
}

function RayPropStayDetailPage({ listing, listingId }: { listing: RayPropStayDetail; listingId: string }) {
  const title = listing.title || 'Shortlet stay';
  const place = [listing.neighborhood, listing.city, listing.state].filter(Boolean).join(', ') || 'Nigeria';
  const images = (listing.listing_images ?? [])
    .filter(item => typeof item.image_url === 'string' && item.image_url.trim())
    .sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)))
    .map(item => item.image_url!.trim())
    .slice(0, 12);
  const providerBaseNightlyNgn = typeof listing.price_per_night === 'number' && listing.price_per_night > 0
    ? Math.round(listing.price_per_night / 100)
    : 0;
  const nightlyRate = providerBaseNightlyNgn > 0
    ? Math.round(providerBaseNightlyNgn * (1 + HAMLET_DOMESTIC_MARKUP_RATE))
    : 0;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-detail-main" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive" aria-labelledby="stay-title">
          <div className="hm-shell hm-band-inner hm-detail-band">
            <Link href="/stays" className="hm-detail-back">
              <ArrowLeft size={16} aria-hidden="true" /> All shortlets
            </Link>
            <div className="hm-band-row">
              <div className="hm-band-copy">
                <p className="hm-label"><MapPin size={14} aria-hidden="true" /> {place}</p>
                <h1 id="stay-title" className="hm-display hm-detail-title">{title}</h1>
              </div>
              <div className="hm-detail-band-action">
                <div className="hm-detail-band-price">
                  {nightlyRate > 0 ? <StayNightlyPrice guestNightlyNgn={nightlyRate} withFeesNote /> : <strong>Price on request</strong>}
                </div>
                <a href="#request-to-book" className="hm-btn hm-btn-lime">
                  Check dates <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
            <StayGallery title={title} images={images} />
          </div>
        </section>

        <div className="hm-shell hm-section-tight">
          <p className="hm-notice" aria-label="Listing source and verification">
            <strong>Listing source: RayProp partner catalogue.</strong> This listing is not presented as having passed HAMLET’s four-pillar verification. Availability and applicable terms must be confirmed before payment.
          </p>
          <div className="hm-detail-layout">
            <div className="hm-detail-content">
              <ul className="hm-detail-specs" aria-label="Key facts">
                {typeof listing.bedrooms === 'number' ? <li><BedDouble size={16} aria-hidden="true" /> {listing.bedrooms} bedrooms</li> : null}
                {typeof listing.bathrooms === 'number' ? <li><Bath size={16} aria-hidden="true" /> {listing.bathrooms} bathrooms</li> : null}
                {typeof listing.max_guests === 'number' ? <li><Users size={16} aria-hidden="true" /> Up to {listing.max_guests} guests</li> : null}
                {listing.property_category ? <li>{formatAccommodationLabel(listing.property_category, listing.bedrooms)}</li> : null}
                {typeof listing.minimum_stay === 'number' ? <li>Minimum stay: {listing.minimum_stay} nights</li> : null}
              </ul>

              <section className="hm-detail-block" aria-labelledby="stay-location">
                <p className="hm-label">Location</p>
                <h2 id="stay-location" className="hm-h3">{place}</h2>
                <p className="hm-body">The exact address and arrival details are shared once your booking is confirmed.</p>
              </section>

              {listing.amenities?.length ? (
                <>
                  <hr className="hm-rule" />
                  <section className="hm-detail-block">
                    <p className="hm-label">Amenities</p>
                    <ul className="hm-detail-amenities">{listing.amenities.map(item => <li key={item}><Check size={16} aria-hidden="true" /> {item}</li>)}</ul>
                  </section>
                </>
              ) : null}

              {listing.house_rules?.length ? (
                <>
                  <hr className="hm-rule" />
                  <section className="hm-detail-block">
                    <p className="hm-label">House rules</p>
                    <ul className="hm-detail-rules">{listing.house_rules.map(item => <li key={item}>{item}</li>)}</ul>
                  </section>
                </>
              ) : null}

              <hr className="hm-rule" />
              <p className="hm-meta">Availability and the final price are confirmed before payment. Sending a request does not charge you or reserve the dates.</p>
            </div>

            <aside id="request-to-book" className="hm-detail-aside" aria-label="Request to book">
              <BookingRequestForm
                propertyId={listingId}
                propertyTitle={title}
                locationLabel={place}
                priceNeedsConfirmation
                guestNightlyRate={nightlyRate}
                cleaningFee={0}
                deposit={0}
                capacity={typeof listing.max_guests === 'number' ? listing.max_guests : 10}
              />
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}


/** Keep property titles concise in search snippets while preserving the full listing title on the page. */
function searchTitle(text: string, max = 46): string {
  const clean = text.replace(/\\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const wholeWord = cut.slice(0, cut.lastIndexOf(' ')).replace(/[ ,;:.]+$/, '');
  return `${wholeWord || cut.trim()}…`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isValidStayRef(id)) {
    return { title: 'Stay unavailable', robots: { index: false, follow: false } };
  }

  const db = getPublicSupabase();
  if (!db) {
    const listing = await getRayPropStayDetail(id);
    if (!listing) return { title: 'Stay unavailable', robots: { index: false, follow: false } };
    const place = [listing.neighborhood, listing.city, listing.state].filter(Boolean).join(', ');
    return {
      title: searchTitle(`${listing.title || 'Shortlet stay'} in ${place || 'Nigeria'}`),
      description: `${listing.title || 'This shortlet stay'} in ${place || 'Nigeria'} is listed from the RayProp partner catalogue. Check the listing details and confirm availability and terms before requesting through HAMLET.`,
      robots: { index: false, follow: false },
    };
  }
  const { data } = await db
    .from('public_properties')
    .select('id,slug,title,area,property_type,bedrooms,capacity,guest_nightly_ngn,image_urls,updated_at')
    .eq('status', 'approved')
    .or(`slug.eq.${id},id.eq.${id}`)
    .maybeSingle();

  if (!data) {
    const listing = await getRayPropStayDetail(id);
    if (!listing) return { title: 'Stay unavailable', robots: { index: false, follow: false } };
    const place = [listing.neighborhood, listing.city, listing.state].filter(Boolean).join(', ');
    return {
      title: `${listing.title || 'Shortlet stay'} in ${place || 'Nigeria'} | HAMLET`,
      description: `${listing.title || 'This shortlet stay'} in ${place || 'Nigeria'} is listed from the RayProp partner catalogue. Check the listing details and confirm availability and terms before requesting through HAMLET.`,
      robots: { index: false, follow: false },
    };
  }

  const areaLabel = data.area || 'Lagos';
  const guestNightly = getValidPublicGuestNightlyNgn(data.guest_nightly_ngn);
  const accommodationSummary = formatAccommodationLabel(
    data.property_type,
    data.bedrooms,
  );
  const priceSnippet =
    guestNightly !== null ? ` · ${formatNaira(guestNightly)}/night` : '';
  const title = searchTitle(`${data.title} in ${areaLabel}`);
  const description = `${accommodationSummary} in ${areaLabel}, Lagos${priceSnippet}. View photos, verification status, house rules and request dates on HAMLET.`;
  const canonicalUrl = buildNextCanonicalUrl(`/stays/${encodeURIComponent(data.slug || data.id)}`);
  const previewVersion = buildPropertyPreviewVersion(data);
  const shareImage = `${HAMLET_CANONICAL_ORIGIN}/api/og/property/${encodeURIComponent(
    data.id,
  )}?v=${encodeURIComponent(previewVersion)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: 'website',
      siteName: HAMLET_BRAND,
      locale: 'en_NG',
      title: `${title} | HAMLET`,
      description,
      url: canonicalUrl,
      images: [
        {
          url: shareImage,
          width: 1200,
          height: 630,
          alt: `${data.title} — ${areaLabel}, Lagos on HAMLET`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | HAMLET`,
      description,
      images: [shareImage],
    },
  };
}

export default async function PropertyDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isValidStayRef(id)) {
    notFound();
  }
  if (id.startsWith('rp-')) {
    const raw = searchParams ? await searchParams : {};
    permanentRedirect(buildStayRedirectPath(id.slice(3), raw));
  }
  const db = getPublicSupabase();

  if (!db) {
    const listing = await getRayPropStayDetail(id);
    if (listing) return <RayPropStayDetailPage listing={listing} listingId={id} />;
    notFound();
  }

  const { data, error } = await db
    .from('public_properties')
    .select(PUBLIC_VIEW_SELECT)
    .eq('status', 'approved')
    .or(`slug.eq.${id},id.eq.${id}`)
    .maybeSingle();

  if (error || !data) {
    const listing = await getRayPropStayDetail(id);
    if (listing) return <RayPropStayDetailPage listing={listing} listingId={id} />;
    notFound();
  }

  const stay = toPublicStayRecord(data as Record<string, unknown>);
  // The id address stays valid forever: send it to the readable one, keeping ?ref=, dates and other parameters.
  if (stay.slug && id !== stay.slug) {
    permanentRedirect(buildStayRedirectPath(stay.slug, searchParams ? await searchParams : undefined));
  }
  const accommodationLabel = formatAccommodationLabel(
    stay.property_type,
    stay.bedrooms,
  );
  const bedroomLabel = formatBedroomCountLabel(stay.bedrooms, stay.property_type);
  const wayfinderMeta = await probePropertyWayfinderMeta(db, stay.id);
  // Best-effort and separate from the main select, so the page keeps working even if the
  // tour_video columns have not been deployed to this database yet.
  const { data: videoRow, error: videoError } = await db
    .from('public_properties')
    .select('tour_video_provider,tour_video_id')
    .eq('id', stay.id)
    .maybeSingle();
  const tourVideo = videoError
    ? null
    : toTourVideo(videoRow?.tour_video_provider, videoRow?.tour_video_id);
  const images = stay.image_urls ?? [];
  const structuredData = buildPropertyDetailSchema({
    stay,
    publicLocationSummary: wayfinderMeta.public_location_summary,
  });

  const place = stay.area || wayfinderMeta.city || 'Lagos';
  const trust = getStayTrustStatus(stay);
  const hasAmenities = Boolean(stay.amenities && stay.amenities.length > 0);
  let section = 0;
  const label = (text: string) => `${String(++section).padStart(2, '0')} / ${text}`;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-property-detail-jsonld" data={structuredData} />

      <main className="hm-main hm-detail-main" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive" aria-labelledby="stay-title">
          <div className="hm-shell hm-band-inner hm-detail-band">
            <Link href="/stays" className="hm-detail-back">
              <ArrowLeft size={16} aria-hidden="true" /> All Lagos shortlets · {place}
            </Link>
            <div className="hm-band-row">
              <div className="hm-band-copy">
                <p className="hm-label">
                  <MapPin size={14} aria-hidden="true" />
                  {place}, Lagos
                </p>
                <h1 id="stay-title" className="hm-display hm-detail-title">
                  {stay.title}
                </h1>
              </div>
              <div className="hm-detail-band-action">
                <StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} withFeesNote className="hm-detail-band-price" />
                <a href="#request-to-book" className="hm-btn hm-btn-lime">
                  Check dates <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
            <StayGallery title={stay.title} images={images} />
          </div>
        </section>

        <div className="hm-shell hm-section-tight">
          <PartnerPropertyDetailBar
            stay={{
              id: stay.id,
              title: stay.title,
              area: stay.area,
              propertyType: stay.property_type,
              bedrooms: stay.bedrooms,
              capacity: stay.capacity,
              guestNightlyNgn: stay.guest_nightly_ngn,
            }}
          />

          <aside className="hm-notice" aria-label="Listing source and verification status">
            <p className="hm-body">
              <strong>Listing source: HAMLET-onboarded catalogue.</strong> Current status: <strong>{trust.badge}</strong>.
            </p>
            <p className="hm-meta">
              {trust.verified
                ? 'All four recorded checks — ownership, identity, authority to list, and physical inspection — are complete.'
                : 'This listing is approved but does not have all four recorded checks complete. Approval is not the same as the “Verified by HAMLET” badge.'}
            </p>
          </aside>

          <div className="hm-detail-layout">
            <div className="hm-detail-content">
              <ul className="hm-detail-specs" aria-label="Key facts">
                <li>
                  <BedDouble size={16} aria-hidden="true" />
                  {bedroomLabel}
                </li>
                {stay.bathrooms != null && (
                  <li>
                    <Bath size={16} aria-hidden="true" />
                    {stay.bathrooms} {stay.bathrooms === 1 ? 'bathroom' : 'bathrooms'}
                  </li>
                )}
                {stay.capacity != null && (
                  <li>
                    <Users size={16} aria-hidden="true" />
                    Up to {stay.capacity} guests
                  </li>
                )}
                <li>{accommodationLabel}</li>
                {stay.bed_setup && <li>{stay.bed_setup}</li>}
              </ul>

              {tourVideo && (
                <section className="hm-detail-block" aria-labelledby="stay-video">
                  <p className="hm-label">{label('Video tour')}</p>
                  <h2 id="stay-video" className="hm-h3">
                    Take a look around
                  </h2>
                  <StayVideo video={tourVideo} title={stay.title} />
                </section>
              )}

              <section className="hm-detail-block" aria-labelledby="stay-location">
                <p className="hm-label">{label('Location')}</p>
                <h2 id="stay-location" className="hm-h3">
                  {place}
                </h2>
                <p className="hm-body">
                  {wayfinderMeta.public_location_summary ||
                    stay.public_address ||
                    `Located in ${stay.area || 'Lagos'}.`}
                </p>
                {wayfinderMeta.public_landmarks && wayfinderMeta.public_landmarks.length > 0 && (
                  <ul className="hm-detail-tags">
                    {wayfinderMeta.public_landmarks.map(lm => (
                      <li key={lm}>Near {lm}</li>
                    ))}
                  </ul>
                )}
                <p className="hm-meta">The exact address and arrival guidance are shared once your booking is confirmed and paid.</p>
              </section>

              {hasAmenities && (
                <>
                  <hr className="hm-rule" />
                  <section className="hm-detail-block" aria-labelledby="stay-amenities">
                    <p className="hm-label" id="stay-amenities">{label('Amenities')}</p>
                    <ul className="hm-detail-amenities">
                      {stay.amenities!.map(amenity => (
                        <li key={amenity}>
                          <Check size={16} aria-hidden="true" />
                          {amenity}
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}

              <hr className="hm-rule" />
              <div className="hm-detail-pair">
                <section className="hm-card hm-detail-mini" aria-labelledby="stay-rules">
                  <p className="hm-label" id="stay-rules">{label('House rules')}</p>
                  {stay.house_rules && stay.house_rules.length > 0 ? (
                    <ul className="hm-detail-rules">
                      {stay.house_rules.map(rule => (
                        <li key={rule}>{rule}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="hm-meta">HAMLET standard rules apply: valid ID at check-in, guests within the stated capacity, no parties or events.</p>
                  )}
                </section>
                <section className="hm-card hm-detail-mini" aria-labelledby="stay-caution">
                  <p className="hm-label" id="stay-caution">{label('Caution terms')}</p>
                  <p className="hm-meta">
                    {Number(stay.refundable_deposit || 0) > 0
                      ? 'A refundable caution deposit is held for this stay and returned after check-out inspection, under the partner’s caution terms.'
                      : 'No caution deposit is required for this stay.'}
                  </p>
                </section>
              </div>

              <section className="hm-detail-block">
                <p className="hm-meta">Availability and the final price are confirmed before payment. Sending a request does not charge you or reserve the dates.</p>
              </section>
            </div>

            <aside id="request-to-book" className="hm-detail-aside" aria-label="Request to book">
              <BookingRequestForm
                propertyId={stay.id}
                propertyTitle={stay.title}
                guestNightlyRate={Number(stay.guest_nightly_ngn || 0)}
                cleaningFee={Number(stay.cleaning_fee || 0)}
                deposit={Number(stay.refundable_deposit || 0)}
                capacity={stay.capacity}
                firstAvailableDate={stay.first_available_date}
              />
              <PropertyEnquiryCard propertyId={stay.id} propertyTitle={stay.title} />
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
