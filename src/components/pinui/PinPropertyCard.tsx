'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BadgeCheck, CheckCircle2, BedDouble, Bath, Users } from 'lucide-react';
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
  const images = useMemo(
    () => (stay.image_urls ?? []).map(url => url.trim()).filter(Boolean),
    [stay.image_urls],
  );
  const [activeImage, setActiveImage] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const usableImages = images.filter(image => !failedImages.includes(image));
  const image = usableImages[Math.min(activeImage, Math.max(usableImages.length - 1, 0))] ?? '';
  const totalPhotos = Math.max(photoCount ?? 0, images.length);
  const trust = getStayTrustStatus(stay);
  const location = (stay.area || '').trim() || 'Location pending';
  const href = `${stayPath(stay)}${querySuffix}`;

  function moveImage(direction: -1 | 1) {
    if (usableImages.length < 2) return;
    setActiveImage(current => (current + direction + usableImages.length) % usableImages.length);
  }

  return (
    <article className="pin-property-card">
      <div className="pin-property-media">
        <Link href={href} className="pin-property-image-link" aria-label={totalPhotos > 1 ? `View all ${totalPhotos} photos of ${stay.title} in ${location}` : `View ${stay.title} in ${location}`}>
          {image ? (
            <img
              src={image}
              alt={`${stay.title} in ${location}`}
              loading="lazy"
              decoding="async"
              onError={() => setFailedImages(current => current.includes(image) ? current : [...current, image])}
            />
          ) : (
            <span className="pin-property-empty">Property photos coming soon</span>
          )}
        </Link>
        <span className="pin-property-shade" aria-hidden="true" />
        <span className="pin-property-trust">
          {trust.verified ? <BadgeCheck size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
          {trust.badge}
        </span>
        {usableImages.length > 1 ? (
          <>
            <div className="pin-property-gallery-controls">
              <button type="button" onClick={() => moveImage(-1)} aria-label="Previous property photo">
                <ArrowLeft size={16} />
              </button>
              <span>{Math.min(activeImage + 1, usableImages.length)} / {usableImages.length}</span>
              <button type="button" onClick={() => moveImage(1)} aria-label="Next property photo">
                <ArrowRight size={16} />
              </button>
            </div>
            <div className="pin-property-dots" aria-label={`${usableImages.length} property photos`}>
              {usableImages.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Show photo ${index + 1}`}
                  aria-current={index === Math.min(activeImage, usableImages.length - 1) ? 'true' : undefined}
                  onClick={() => setActiveImage(index)}
                />
              ))}
            </div>
          </>
        ) : totalPhotos > 1 ? (
          <span className="pin-property-photo-count">View all {totalPhotos} photos</span>
        ) : null}
        <div className="pin-property-overlay">
          <p className="pin-property-location">{location}</p>
          <h3>{stay.title}</h3>
          <div className="pin-property-facts">
            {typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? <span><BedDouble size={15} /> {stay.bedrooms} {stay.bedrooms === 1 ? 'bed' : 'beds'}</span> : null}
            {typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? <span><Bath size={15} /> {stay.bathrooms} {stay.bathrooms === 1 ? 'bath' : 'baths'}</span> : null}
            {typeof stay.capacity === 'number' && stay.capacity > 0 ? <span><Users size={15} /> {stay.capacity} guests</span> : null}
          </div>
          <div className="pin-property-footer">
            <div className="pin-property-price">
              <StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} withFeesNote />
            </div>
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
