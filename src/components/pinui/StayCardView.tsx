'use client';

import { useId } from 'react';
import Link from 'next/link';
import { BadgeCheck, BedDouble, Users } from 'lucide-react';
import { StayNightlyPrice } from '@/components/site/SiteShell';
import { useCurrency } from '@/lib/currency';
import { optimizedImageProps } from '@/lib/optimizedImage';
import { nightsBetween } from '@/lib/pricing';
import { PartnerSharePropertyButton } from './PartnerSharePropertyButton';
import { useHideBrokenPhoto } from './useHideBrokenPhoto';

export type StayTrip = { checkIn: string; checkOut: string };

export type StayCardViewProps = {
  href: string;
  title: string;
  location: string;
  image: string;
  bedrooms?: number | null;
  guests?: number | null;
  /** Guest-facing nightly price in naira, fees included. */
  guestNightlyNgn: number | null;
  cleaningFeeNgn?: number;
  /** True when HAMLET confirms the final price after the request, so the stay total can only be approximate. */
  totalIsEstimate?: boolean;
  /** Valid chosen dates. With them the card shows the total for the stay instead of the nightly price. */
  trip?: StayTrip;
  /** Only for listings with all four checks recorded. Other cards carry no label rather than a vague one. */
  verified?: boolean;
  sharePropertyId?: string;
  priority?: boolean;
};

const known = (value: number | null | undefined): value is number => typeof value === 'number' && value > 0;

/** The one stay card, whatever the listing's source: a photo and three short lines. Everything else is on the stay page. */
export function StayCardView({
  href, title, location, image, bedrooms, guests, guestNightlyNgn, cleaningFeeNgn = 0,
  totalIsEstimate = false, trip, verified = false, sharePropertyId, priority = false,
}: StayCardViewProps) {
  const { broken, photoRef, onPhotoError } = useHideBrokenPhoto();
  const { formatPrice } = useCurrency();
  const detailsId = useId();

  // A photo that fails to load hides the whole card.
  if (broken) return null;

  const nights = trip ? nightsBetween(trip.checkIn, trip.checkOut) : 0;
  const cleaning = Number.isFinite(cleaningFeeNgn) ? Math.max(0, Math.round(cleaningFeeNgn)) : 0;
  // Same sum as the booking form: the nightly price already includes our fee; cleaning is added once.
  const total = nights > 0 && known(guestNightlyNgn) ? Math.round(guestNightlyNgn) * nights + cleaning : null;

  return (
    <article className="pin-property-card" data-hamlet-reveal>
      <Link href={href} className="pin-property-card-link" aria-label={`View ${title} in ${location}`} aria-describedby={detailsId}>
        <div className="pin-property-media">
          {image ? (
            <img ref={photoRef} onError={onPhotoError} className="pin-property-cover" {...optimizedImageProps(image)} alt={`${title} in ${location}`} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photo coming soon</span>
          )}
          {verified && <span className="pin-property-status"><BadgeCheck size={14} strokeWidth={2} aria-hidden="true" /><span>Verified<span className="pin-property-status-by"> by HAMLET</span></span></span>}
        </div>
        <div className="pin-property-body">
          <h3>{title}</h3>
          <div className="pin-property-line" id={detailsId}>
            <span className="pin-property-address">{location}</span>
            {known(bedrooms) && <span className="pin-property-fact"><BedDouble size={16} strokeWidth={1.7} aria-hidden="true" />{bedrooms}<span className="hm-sr-only"> {bedrooms === 1 ? 'bedroom' : 'bedrooms'}</span></span>}
            {known(guests) && <span className="pin-property-fact"><Users size={15} strokeWidth={1.7} aria-hidden="true" />{guests}<span className="hm-sr-only"> {guests === 1 ? 'guest' : 'guests'}</span></span>}
          </div>
          {total !== null ? (
            <p className="pin-property-price pin-property-total">
              <b>{totalIsEstimate ? 'About ' : ''}{formatPrice(total)}</b> <span>/ {nights} {nights === 1 ? 'night' : 'nights'}</span>
            </p>
          ) : (
            <div className="pin-property-price">
              {known(guestNightlyNgn) ? <StayNightlyPrice guestNightlyNgn={guestNightlyNgn} compact /> : 'Price on request'}
            </div>
          )}
        </div>
      </Link>
      {sharePropertyId ? <PartnerSharePropertyButton propertyId={sharePropertyId} title={title} location={location} /> : null}
    </article>
  );
}
