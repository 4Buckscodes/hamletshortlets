'use client';

import { useState } from 'react';
import { PinPropertyCard } from '@/components/pinui/PinPropertyCard';
import { RayPropStayCard, type RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import type { PublicStayRecord } from '@/lib/next-supabase';

const PAGE_SIZE = 24;

/** The stays on a Lagos area page: the first batch at once, the rest behind a "Show more" button. */
export function AreaStayList({
  stays,
  partnerStays,
  areaFilter,
}: {
  stays: PublicStayRecord[];
  partnerStays: RayPropListingSummary[];
  areaFilter: string;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const total = stays.length + partnerStays.length;
  const shownOwn = stays.slice(0, visible);
  const shownPartner = partnerStays.slice(0, Math.max(0, visible - stays.length));
  const left = total - shownOwn.length - shownPartner.length;

  return (
    <>
      <div className="hp-stays">
        {shownOwn.map(stay => <PinPropertyCard key={stay.id} stay={stay} />)}
        {shownPartner.map((stay, index) => (
          <RayPropStayCard key={stay.id || stay.unique_listing_id || `listing-${index}`} stay={stay} areaFilter={areaFilter} />
        ))}
      </div>
      {left > 0 ? (
        <div className="hp-more-stays">
          <p>Showing {total - left} of {total}</p>
          <button type="button" className="hm-btn hm-btn-primary" onClick={() => setVisible(count => count + PAGE_SIZE)}>
            Show {Math.min(left, PAGE_SIZE)} more
          </button>
        </div>
      ) : null}
    </>
  );
}
