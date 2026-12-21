import Link from 'next/link';
import { BedDouble, Bath, Users } from 'lucide-react';
import { optimizedImageProps } from '@/lib/optimizedImage';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustStatus } from '@/lib/discovery';
import { stayPath } from '@/lib/stayRoutes';
import { HAMLET_DOMESTIC_MARKUP_RATE } from '@/lib/pricing';
import { StayNightlyPrice } from '@/components/site/SiteShell';
import { PartnerSharePropertyButton } from '@/components/pinui/PartnerSharePropertyButton';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

/**
 * Homepage stay cards, drawn on the server.
 *
 * These look exactly like PinPropertyCard and RayPropStayCard (a test keeps the two in step), but they have no hooks, so
 * the browser does not run them at all: it only attaches to the HTML. Only the price (it follows the visitor's currency)
 * and the partner-only share button stay interactive. A card whose photo fails to load is hidden by the homepage
 * itself (see useHideBrokenCards), because a server component cannot carry an onError handler.
 */

type Fact = { label: string; icon: typeof BedDouble };

function CardFacts({ facts }: { facts: Fact[] }) {
  return (
    <div className="pin-property-facts">
      {facts.map(({ label, icon: Icon }) => <span key={label}><Icon size={15} strokeWidth={1.7} />{label}</span>)}
    </div>
  );
}

export function HomeStayCard({ stay, priority = false }: { stay: PublicStayRecord; priority?: boolean }) {
  const image = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean) ?? '';
  const rawLocation = (stay.area || stay.public_address || '').trim();
  const locationParts = rawLocation.split(',').map(part => part.trim()).filter(Boolean);
  const location = (locationParts.find(part => /maryland|lekki|ikate|ikoyi|yaba|ikeja|ajah|gbagada|victoria island|shomolu|surulere|magodo/i.test(part)) || locationParts[0] || 'Lagos').replace(/^Mende\s+/i, '');
  const href = stayPath(stay);
  const trust = getStayTrustStatus(stay);
  const facts = [
    typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? { label: `Bed: ${stay.bedrooms}`, icon: BedDouble } : null,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? { label: `Baths: ${stay.bathrooms}`, icon: Bath } : null,
    typeof stay.capacity === 'number' && stay.capacity > 0 ? { label: `Guests: ${stay.capacity}`, icon: Users } : null,
  ].filter((item): item is Fact => item !== null);

  return (
    <article className="pin-property-card" data-hamlet-reveal>
      <Link href={href} className="pin-property-card-link" aria-label={`View ${stay.title} in ${location}`}>
        <div className="pin-property-media">
          {image ? (
            <img className="pin-property-cover" {...optimizedImageProps(image)} alt={`${stay.title} in ${location}`} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photo coming soon</span>
          )}
          <span className="pin-property-status">{trust.badge}</span>
          <div className="pin-property-overlay">
            <div className="pin-property-title-price">
              <div className="pin-property-heading">
                <h3>{stay.title}</h3>
                <p className="pin-property-address">{location}</p>
              </div>
              <span className="pin-property-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} compact /></span>
            </div>
            <div className="pin-property-divider" />
            <CardFacts facts={facts} />
          </div>
        </div>
      </Link>
      <PartnerSharePropertyButton propertyId={stay.id} />
    </article>
  );
}

export function HomeRayPropCard({ stay, priority = false }: { stay: RayPropListingSummary; priority?: boolean }) {
  const image = stay.listing_images?.find(item => item.is_primary)?.image_url || stay.listing_images?.[0]?.image_url || '';
  const providerBaseNightlyNgn = typeof stay.price_per_night === 'number' && stay.price_per_night > 0
    ? stay.price_per_night / 100
    : null;
  const guestNightlyNgn = providerBaseNightlyNgn !== null
    ? Math.round(providerBaseNightlyNgn * (1 + HAMLET_DOMESTIC_MARKUP_RATE))
    : null;
  const location = (stay.neighborhood || stay.city || 'Lagos').trim();
  const listingId = stay.id || stay.unique_listing_id || '';
  const detailParams = new URLSearchParams();
  if (stay.state) detailParams.set('state', stay.state);
  if (stay.city) detailParams.set('city', stay.city);
  const detailHref = listingId
    ? `/stays/${encodeURIComponent(listingId)}${detailParams.size ? `?${detailParams.toString()}` : ''}`
    : '/stays';
  const facts = [
    typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? { label: `Bed: ${stay.bedrooms}`, icon: BedDouble } : null,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? { label: `Baths: ${stay.bathrooms}`, icon: Bath } : null,
    typeof stay.max_guests === 'number' && stay.max_guests > 0 ? { label: `Guests: ${stay.max_guests}`, icon: Users } : null,
  ].filter((item): item is Fact => item !== null);

  return (
    <article className="pin-property-card" data-hamlet-reveal>
      <Link href={detailHref} className="pin-property-card-link" aria-label={`View ${stay.title || 'shortlet apartment'} in ${location || 'Nigeria'}`}>
        <div className="pin-property-media">
          {image ? (
            <img className="pin-property-cover" {...optimizedImageProps(image)} alt={`${stay.title || 'Shortlet apartment'} in ${location || 'Nigeria'}`} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photo coming soon</span>
          )}

          <div className="pin-property-overlay">
            <div className="pin-property-title-price">
              <div className="pin-property-heading">
                <h3>{stay.title || 'Shortlet apartment'}</h3>
                <p className="pin-property-address">{location || 'Lagos'}</p>
              </div>
              <span className="pin-property-price">{guestNightlyNgn !== null ? <StayNightlyPrice guestNightlyNgn={guestNightlyNgn} compact /> : 'Price on request'}</span>
            </div>
            <div className="pin-property-divider" />
            <CardFacts facts={facts} />
          </div>
        </div>
      </Link>
      {listingId ? <PartnerSharePropertyButton propertyId={`rayprop:${listingId}`} /> : null}
    </article>
  );
}
