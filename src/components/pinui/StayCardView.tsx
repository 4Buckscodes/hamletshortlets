'use client';

import { useId } from 'react';
import Link from 'next/link';
import { Bath, BedDouble, Users } from 'lucide-react';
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
  bathrooms?: number | null;
  guests?: number | null;
  /** Guest-facing nightly price in naira, fees included. */
  guestNightlyNgn: number | null;
  cleaningFeeNgn?: number;
  /** True when HAMLET confirms the final price after the request, so the stay total can only be approximate. */
  totalIsEstimate?: boolean;
  /** Valid chosen dates. With them the card also shows the total for the stay. */
  trip?: StayTrip;
  /** Only for listings with all four checks recorded. Other cards carry no label rather than a vague one. */
  verified?: boolean;
  sharePropertyId?: string;
  priority?: boolean;
};

const known = (value: number | null | undefined): value is number => typeof value === 'number' && value > 0;

/** The one stay card, whatever the listing's source. */
export function StayCardView({
  href, title, location, image, bedrooms, bathrooms, guests, guestNightlyNgn, cleaningFeeNgn = 0,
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
          {verified && <span className="pin-property-status">Verified by HAMLET</span>}
        </div>
        <div className="pin-property-body">
          <h3>{title}</h3>
          <p className="pin-property-address">{location}</p>
          <div className="pin-property-details" id={detailsId}>
            {(known(bedrooms) || known(bathrooms) || known(guests)) && (
              <div className="pin-property-facts">
                {known(bedrooms) && <span><BedDouble size={15} strokeWidth={1.7} aria-hidden="true" />{bedrooms} bed</span>}
                {known(bathrooms) && <span className="pin-property-fact-bath"><Bath size={15} strokeWidth={1.7} aria-hidden="true" />{bathrooms} bath</span>}
                {known(guests) && <span><Users size={15} strokeWidth={1.7} aria-hidden="true" />{guests} {guests === 1 ? 'guest' : 'guests'}</span>}
              </div>
            )}
            <div className="pin-property-price">
              {known(guestNightlyNgn) ? <StayNightlyPrice guestNightlyNgn={guestNightlyNgn} compact /> : 'Price on request'}
            </div>
            {total !== null && (
              <p className="pin-property-total">
                <b>{totalIsEstimate ? 'About ' : ''}{formatPrice(total)}</b> for {nights} {nights === 1 ? 'night' : 'nights'}{cleaning > 0 ? ', with cleaning' : ''}
              </p>
            )}
          </div>
        </div>
      </Link>
      {sharePropertyId ? <PartnerSharePropertyButton propertyId={sharePropertyId} /> : null}
    </article>
  );
}
