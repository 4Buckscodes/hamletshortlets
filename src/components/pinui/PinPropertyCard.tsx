'use client';

import Link from 'next/link';
import { BadgeCheck, CheckCircle2, BedDouble, Bath, Users } from 'lucide-react';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustStatus } from '@/lib/discovery';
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
  const trust = getStayTrustStatus(stay);
  const location = (stay.public_address || stay.area || '').trim() || 'Location pending';
  const href = `${stayPath(stay)}${querySuffix}`;

  return (
    <article className="pin-property-card">
      <div className="pin-property-media">
        <Link href={href} className="pin-property-image-link" aria-label={`View ${stay.title} in ${location}`}>
          {image ? (
            <img src={image} alt={`${stay.title} in ${location}`} loading="lazy" decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photos coming soon</span>
          )}
        </Link>
        <span className="pin-property-shade" aria-hidden="true" />
        <div className="pin-property-overlay">
          <h3>{stay.title}</h3>
          <p className="pin-property-location">{location}</p>
          <span className="pin-property-trust">{trust.verified ? <BadgeCheck size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}{trust.badge}</span>
          <div className="pin-property-facts">
            {typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? <span><BedDouble size={15} /> {stay.bedrooms} {stay.bedrooms === 1 ? 'bed' : 'beds'}</span> : null}
            {typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? <span><Bath size={15} /> {stay.bathrooms} {stay.bathrooms === 1 ? 'bath' : 'baths'}</span> : null}
            {typeof stay.capacity === 'number' && stay.capacity > 0 ? <span><Users size={15} /> {stay.capacity} guests</span> : null}
          </div>
          <div className="pin-property-footer">
            <div className="pin-property-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} /></div>
          </div>
        </div>
      </div>
    </article>
  );
}
