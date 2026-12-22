'use client';

import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustStatus } from '@/lib/discovery';
import { stayPath } from '@/lib/stayRoutes';
import { StayCardView, type StayTrip } from './StayCardView';

/** A HAMLET listing as a stay card. */
export function PinPropertyCard({
  stay,
  querySuffix = '',
  trip,
  priority = false,
}: {
  stay: PublicStayRecord;
  querySuffix?: string;
  trip?: StayTrip;
  /** Load this photo eagerly with high priority (use for the first card above the fold). */
  priority?: boolean;
}) {
  const image = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean) ?? '';
  const rawLocation = (stay.area || stay.public_address || '').trim();
  const locationParts = rawLocation.split(',').map(part => part.trim()).filter(Boolean);
  const location = (locationParts.find(part => /maryland|lekki|ikate|ikoyi|yaba|ikeja|ajah|gbagada|victoria island|shomolu|surulere|magodo/i.test(part)) || locationParts[0] || 'Lagos').replace(/^Mende\s+/i, '');

  return (
    <StayCardView
      href={`${stayPath(stay)}${querySuffix}`}
      title={stay.title}
      location={location}
      image={image}
      bedrooms={stay.bedrooms}
      bathrooms={stay.bathrooms}
      guests={stay.capacity}
      guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)}
      cleaningFeeNgn={Number(stay.cleaning_fee ?? 0)}
      trip={trip}
      // The label guests see must match the verification actually completed (never a fixed claim).
      verified={getStayTrustStatus(stay).verified}
      sharePropertyId={stay.id}
      priority={priority}
    />
  );
}
