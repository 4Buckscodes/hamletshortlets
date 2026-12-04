import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Bath, BedDouble, MapPin, Users } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/site/SiteShell';
import { PartnerAvailabilityCheck } from '@/components/site/PartnerAvailabilityCheck';

type PartnerListing = {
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
  listing_images?: Array<{ image_url?: string; is_primary?: boolean }>;
};

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ area?: string; bedrooms?: string }> };

async function getPartnerListing(id: string, filters?: { area?: string; bedrooms?: string }): Promise<PartnerListing | null> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !key) return null;

  try {
    const response = await fetch(`${baseUrl}/functions/v1/rayprop-public-listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ city: 'Lagos', neighborhood: filters?.area || undefined, bedrooms: filters?.bedrooms && /^\d+$/.test(filters.bedrooms) ? Number(filters.bedrooms) : undefined }),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload?.ok || payload?.environment !== 'sandbox' || !Array.isArray(payload.data)) return null;
    const listing = (payload.data as PartnerListing[]).find(item =>
      item.id === id || item.unique_listing_id === id,
    );
    return listing ?? null;
  } catch {
    return null;
  }
}

function formatNairaFromKobo(value?: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(value / 100);
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params;
  const filters = searchParams ? await searchParams : undefined;
  const listing = await getPartnerListing(id, filters);
  if (!listing) return { title: 'Partner stay unavailable | HAMLET', robots: { index: false, follow: false } };
  const place = [listing.neighborhood, listing.city].filter(Boolean).join(', ');
  return {
    title: `${listing.title || 'Partner stay'} in ${place || 'Lagos'} | HAMLET`,
    description: `Explore this HAMLET partner listing in ${place || 'Lagos'}. Check dates and request a confirmed quote.`,
    robots: { index: false, follow: false },
  };
}

export default async function PartnerStayDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const filters = searchParams ? await searchParams : undefined;
  const listing = await getPartnerListing(id, filters);
  if (!listing) notFound();

  const listingId = listing.id || listing.unique_listing_id;
  if (!listingId) notFound();

  const place = [listing.neighborhood, listing.city, listing.state].filter(Boolean).join(', ') || 'Lagos';
  const price = formatNairaFromKobo(listing.price_per_night);
  const images = (listing.listing_images ?? [])
    .filter(item => typeof item.image_url === 'string' && item.image_url.trim())
    .sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)))
    .slice(0, 12);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-detail-main" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive">
          <div className="hm-shell hm-band-inner hm-detail-band">
            <Link href="/stays" className="hm-detail-back"><ArrowLeft size={16} aria-hidden="true" /> Back to all stays</Link>
            <div className="hm-band-row">
              <div className="hm-band-copy">
                <p className="hm-label"><MapPin size={14} aria-hidden="true" /> HAMLET partner listing · {place}</p>
                <h1 className="hm-display hm-detail-title">{listing.title || 'Partner shortlet'}</h1>
                <p className="hm-meta">Partner-supplied listing information. This listing is not represented as independently verified by HAMLET.</p>
              </div>
              <div className="hm-detail-band-action">
                <div className="hm-detail-band-price">
                  <strong>{price || 'Price on request'}</strong>
                  {price ? <span className="hm-meta"> / night · indicative provider price</span> : null}
                </div>
                <a href="#partner-availability-title" className="hm-btn hm-btn-lime">Check dates</a>
              </div>
            </div>
            {images.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 12, marginTop: 24 }}>
                {images.map((item, index) => (
                  <img key={item.image_url!} src={item.image_url!} alt={`${listing.title || 'Partner stay'} photo ${index + 1}`} loading={index === 0 ? 'eager' : 'lazy'} style={{ width: '100%', height: 250, objectFit: 'cover', borderRadius: 14 }} />
                ))}
              </div>
            ) : (
              <div className="hm-surface-muted" style={{ marginTop: 24, minHeight: 220, display: 'grid', placeItems: 'center', borderRadius: 14 }}>Photos are not available for this listing yet.</div>
            )}
          </div>
        </section>

        <div className="hm-shell hm-section-tight">
          <div className="hm-detail-layout">
            <div className="hm-detail-content">
              <section className="hm-detail-block">
                <p className="hm-label">At a glance</p>
                <ul className="hm-detail-specs">
                  {typeof listing.bedrooms === 'number' ? <li><BedDouble size={16} aria-hidden="true" /> {listing.bedrooms} bedrooms</li> : null}
                  {typeof listing.bathrooms === 'number' ? <li><Bath size={16} aria-hidden="true" /> {listing.bathrooms} bathrooms</li> : null}
                  {typeof listing.max_guests === 'number' ? <li><Users size={16} aria-hidden="true" /> Up to {listing.max_guests} guests</li> : null}
                  {listing.property_category ? <li>{listing.property_category}</li> : null}
                  {typeof listing.minimum_stay === 'number' ? <li>Minimum stay: {listing.minimum_stay} nights</li> : null}
                </ul>
              </section>

              <hr className="hm-rule" />
              <section className="hm-detail-block">
                <p className="hm-label">Location</p>
                <h2 className="hm-h3">{place}</h2>
                <p className="hm-meta">The catalogue does not expose the exact property address. Location details are limited to the neighbourhood and city supplied by the partner.</p>
              </section>

              {listing.amenities?.length ? (
                <>
                  <hr className="hm-rule" />
                  <section className="hm-detail-block">
                    <p className="hm-label">Amenities</p>
                    <ul className="hm-detail-amenities">
                      {listing.amenities.map(item => <li key={item}>{item}</li>)}
                    </ul>
                  </section>
                </>
              ) : null}

              <hr className="hm-rule" />
              <section className="hm-detail-block">
                <p className="hm-label">Before you book</p>
                <h2 className="hm-h3">A few important details</h2>
                <ul className="hm-detail-rules">
                  <li>This is a partner listing, not a HAMLET-owned property.</li>
                  <li>Availability shown here is preliminary and must be reconfirmed before a booking is accepted.</li>
                  <li>The displayed nightly price is indicative. A formal quote is needed for the final amount.</li>
                  <li>Exact address and arrival instructions are not displayed on this page.</li>
                  <li>HAMLET has not yet enabled booking or payment for this partner listing.</li>
                </ul>
                {(listing.check_in_time || listing.check_out_time) ? (
                  <p className="hm-meta">Partner-supplied times: {listing.check_in_time ? `Check-in ${listing.check_in_time}` : ''}{listing.check_in_time && listing.check_out_time ? ' · ' : ''}{listing.check_out_time ? `Check-out ${listing.check_out_time}` : ''}</p>
                ) : null}
              </section>
            </div>
            <aside className="hm-detail-aside">
              <PartnerAvailabilityCheck listingId={listingId} />
              <div className="hm-card" style={{ padding: 20 }}>
                <p className="hm-label">Booking status</p>
                <h2 className="hm-h3">Requests are not open yet</h2>
                <p className="hm-meta">HAMLET is preparing the partner booking and quote process. Checking dates does not reserve the property or collect payment.</p>
                <Link href="/stays" className="hm-btn hm-btn-secondary" style={{ display: 'inline-flex', marginTop: 8 }}>Explore other stays</Link>
              </div>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
