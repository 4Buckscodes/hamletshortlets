'use client';

import Link from 'next/link';
import { BedDouble, Bath, Users } from 'lucide-react';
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
  const location = (stay.public_address || stay.area || '').trim() || 'Location pending';
  const href = `${stayPath(stay)}${querySuffix}`;

  const facts = [
    typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? `${stay.bedrooms} bed${stay.bedrooms === 1 ? '' : 's'}` : null,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? `${stay.bathrooms} bath${stay.bathrooms === 1 ? '' : 's'}` : null,
    typeof stay.capacity === 'number' && stay.capacity > 0 ? `${stay.capacity} guests` : null,
  ].filter(Boolean).join(' · ');
  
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
          <p className="pin-property-summary-meta">
            <span>{location}</span>
            {facts ? <span> · {facts}</span> : null}
            <span className="pin-property-summary-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} /></span>
          </p>
        </div>
      </Link>
    </article>
  );;
}
