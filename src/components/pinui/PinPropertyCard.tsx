'use client';

import Link from 'next/link';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { stayPath } from '@/lib/stayRoutes';
import { StayNightlyPrice } from '@/components/site/SiteShell';

export function PinPropertyCard({
  stay,
  querySuffix = '',
}: {
  stay: PublicStayRecord;
  querySuffix?: string;
  /** @deprecated Preview cards intentionally render a single cover image. */
  photoCount?: number;
}) {
  const image = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean) ?? '';
  const rawLocation = (stay.area || stay.public_address || '').trim();
  const locationParts = rawLocation.split(',').map(part => part.trim()).filter(Boolean);
  const location = (locationParts.find(part => /maryland|lekki|ikate|ikoyi|yaba|ikeja|ajah|gbagada|victoria island|shomolu|surulere|magodo/i.test(part)) || locationParts[0] || 'Lagos').replace(/^Mende\\s+/i, '');
  const href = `${stayPath(stay)}${querySuffix}`;


  return (
    <article className="pin-property-card">
      <Link href={href} className="pin-property-card-link" aria-label={`View ${stay.title} in ${location}`}>
        <div className="pin-property-media">
          {image ? (
            <img className="pin-property-cover" src={image} alt={`${stay.title} in ${location}`} loading="lazy" decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photos coming soon</span>
          )}
        </div>
        <div className="pin-property-summary">
          <h3 className="pin-property-summary-title">{stay.title}</h3>
          <div className="pin-property-summary-meta">
            <span className="pin-property-summary-location">{location}</span>
            <span className="pin-property-summary-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} /></span>
          </div>
        </div>
      </Link>
    </article>
  );
}
