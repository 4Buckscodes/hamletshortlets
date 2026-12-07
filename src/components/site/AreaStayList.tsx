'use client';

import { useMemo, useState } from 'react';
import { PinPropertyCard } from '@/components/pinui/PinPropertyCard';
import { RayPropStayCard, type RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { buildSubareaChips, subareaKey } from '@/lib/areaSubareas';

const PAGE_SIZE = 24;

type Item =
  | { kind: 'own'; key: string; stay: PublicStayRecord }
  | { kind: 'partner'; key: string; stay: RayPropListingSummary };

/**
 * The stays on a Lagos area page: sub-area chips on top, the first batch of cards, and the rest
 * behind a "Show more" button. Choosing a chip narrows the list and starts again from the first batch.
 */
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
  const [subarea, setSubarea] = useState<string>('');

  const items = useMemo<Item[]>(
    () => [
      ...stays.map((stay): Item => ({ kind: 'own', key: subareaKey(stay.area), stay })),
      ...partnerStays.map((stay): Item => ({ kind: 'partner', key: subareaKey(stay.neighborhood || stay.city), stay })),
    ],
    [stays, partnerStays],
  );
  const chips = useMemo(
    () => buildSubareaChips([...stays.map(stay => stay.area), ...partnerStays.map(stay => stay.neighborhood || stay.city)]),
    [stays, partnerStays],
  );

  const matching = subarea ? items.filter(item => item.key === subarea) : items;
  const shown = matching.slice(0, visible);
  const left = matching.length - shown.length;

  function choose(key: string) {
    setSubarea(key);
    setVisible(PAGE_SIZE);
  }

  return (
    <>
      {chips.length > 0 ? (
        <div className="hm-chip-row" role="group" aria-label="Filter by neighbourhood" style={{ marginBottom: 24 }}>
          <button type="button" className="hm-chip" aria-pressed={subarea === ''} onClick={() => choose('')}>
            All<span className="hm-chip-count">{items.length}</span>
          </button>
          {chips.map(chip => (
            <button key={chip.key} type="button" className="hm-chip" aria-pressed={subarea === chip.key} onClick={() => choose(chip.key)}>
              {chip.label}<span className="hm-chip-count">{chip.count}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="hp-stays">
        {shown.map((item, index) =>
          item.kind === 'own' ? (
            <PinPropertyCard key={item.stay.id} stay={item.stay} />
          ) : (
            <RayPropStayCard key={item.stay.id || item.stay.unique_listing_id || `listing-${index}`} stay={item.stay} areaFilter={areaFilter} />
          ),
        )}
      </div>
      {left > 0 ? (
        <div className="hp-more-stays">
          <p>Showing {shown.length} of {matching.length}</p>
          <button type="button" className="hm-btn hm-btn-primary" onClick={() => setVisible(count => count + PAGE_SIZE)}>
            Show {Math.min(left, PAGE_SIZE)} more
          </button>
        </div>
      ) : null}
    </>
  );
}
