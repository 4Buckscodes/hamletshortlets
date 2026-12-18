'use client';

import { optimizedImageProps } from '@/lib/optimizedImage';
import Link from 'next/link';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustStatus } from '@/lib/discovery';
import { stayPath } from '@/lib/stayRoutes';
import { StayNightlyPrice } from '@/components/site/SiteShell';
import { BedDouble, Bath, Users } from 'lucide-react';
import { useHideBrokenPhoto } from './useHideBrokenPhoto';
import { PartnerSharePropertyButton } from './PartnerSharePropertyButton';

export function PinPropertyCard({
  stay,
  querySuffix = '',
  priority = false,
}: {
  stay: PublicStayRecord;
  querySuffix?: string;
  /** Load this photo eagerly with high priority (use for the first card above the fold). */
  priority?: boolean;
  /** @deprecated Preview cards intentionally render a single cover image. */
  photoCount?: number;
}) {
  const { broken, photoRef, onPhotoError } = useHideBrokenPhoto();
  const image = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean) ?? '';
  const rawLocation = (stay.area || stay.public_address || '').trim();
  const locationParts = rawLocation.split(',').map(part => part.trim()).filter(Boolean);
  const location = (locationParts.find(part => /maryland|lekki|ikate|ikoyi|yaba|ikeja|ajah|gbagada|victoria island|shomolu|surulere|magodo/i.test(part)) || locationParts[0] || 'Lagos').replace(/^Mende\s+/i, '');
  const href = `${stayPath(stay)}${querySuffix}`;
  // The label guests see must match the verification actually completed (never a fixed claim).
  const trust = getStayTrustStatus(stay);
  const facts = [
    typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? { label: `Bed: ${stay.bedrooms}`, icon: BedDouble } : null,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? { label: `Baths: ${stay.bathrooms}`, icon: Bath } : null,
    typeof stay.capacity === 'number' && stay.capacity > 0 ? { label: `Guests: ${stay.capacity}`, icon: Users } : null,
  ].filter((item): item is {label:string;icon:typeof BedDouble} => item !== null);


  // A photo that fails to load hides the whole card.
  if (broken) return null;

  return (
    <article className="pin-property-card" data-hamlet-reveal>
      <Link href={href} className="pin-property-card-link" aria-label={`View ${stay.title} in ${location}`}>
        <div className="pin-property-media">
          {image ? (
            <img ref={photoRef} onError={onPhotoError} className="pin-property-cover" {...optimizedImageProps(image)} alt={`${stay.title} in ${location}`} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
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
            <div className="pin-property-facts">
              {facts.map(({label,icon:Icon}) => <span key={label}><Icon size={15} strokeWidth={1.7}/>{label}</span>)}
            </div>
          </div>
        </div>
      </Link>
      <PartnerSharePropertyButton propertyId={stay.id} />
    </article>
  );
}
