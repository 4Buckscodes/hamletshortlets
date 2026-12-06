'use client';

import Link from 'next/link';
import { ArrowRight, BadgeCheck, CheckCircle2, BedDouble, Bath, Users } from 'lucide-react';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustStatus } from '@/lib/discovery';
import { stayPath } from '@/lib/stayRoutes';
import { StayNightlyPrice } from '@/components/site/SiteShell';

export function PinPropertyCard({
  stay,
  photoCount,
  querySuffix = '',
}: {
  stay: PublicStayRecord;
  photoCount?: number;
  querySuffix?: string;
}) {
  const image = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean) ?? '';
  const trust = getStayTrustStatus(stay);
  const location = (stay.area || '').trim() || 'Location pending';
  const href = `${stayPath(stay)}${querySuffix}`;

  return (
    <article className="pin-property-card">
      <div className="pin-property-media">
        <Link href={href} className="pin-property-image-link" aria-label={totalPhotos > 1 ? `View all ${totalPhotos} photos of ${stay.title} in ${location}` : `View ${stay.title} in ${location}`}>
          {totalPhotos > 1 ? <span className="sr-only">View all {totalPhotos} photos</span> : null}
          {image ? (
            <img src={image} alt={`${stay.title} in ${location}`} loading="lazy" decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photos coming soon</span>
          )}
        </Link>
        <span className="pin-property-shade" aria-hidden="true" />
        <span className="pin-property-trust">
          {trust.verified ? <BadgeCheck size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
          {trust.badge}
        </span>
        <div className="pin-property-overlay">
          <h3>{stay.title}</h3>
          <p className="pin-property-location">{location}</p>
          <div className="pin-property-facts">
            {typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? <span><BedDouble size={15} /> {stay.bedrooms} {stay.bedrooms === 1 ? 'bed' : 'beds'}</span> : null}
            {typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? <span><Bath size={15} /> {stay.bathrooms} {stay.bathrooms === 1 ? 'bath' : 'baths'}</span> : null}
            {typeof stay.capacity === 'number' && stay.capacity > 0 ? <span><Users size={15} /> {stay.capacity} guests</span> : null}
          </div>
          <div className="pin-property-footer">
            <div className="pin-property-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} withFeesNote /></div>
            <Link href={href} className="pin-property-reserve">Reserve Now <ArrowRight size={16} /></Link>
          </div>
          <p className="pin-property-booking-note">
            {stay.first_available_date ? `From ${stay.first_available_date} · dates confirmed by partner` : 'Request to book · partner confirms dates'}
          </p>
        </div>
      </div>
    </article>
  );
}
