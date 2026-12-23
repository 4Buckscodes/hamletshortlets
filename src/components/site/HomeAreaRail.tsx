'use client';

import Link from 'next/link';
import { optimizedImageProps } from '@/lib/optimizedImage';
import { useRef } from 'react';
import { DISCOVERY_NEIGHBOURHOODS } from '@/lib/discovery';

/**
 * Lagos areas as photo tiles under the homepage search. Each tile opens the stays page for that area.
 * Touch screens scroll it with a swipe; with a mouse it can be dragged sideways as well.
 */
export function HomeAreaRail() {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 });

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !rail.current) return;
    drag.current = { active: true, moved: false, startX: event.clientX, startScroll: rail.current.scrollLeft };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state.active || !rail.current) return;
    const delta = event.clientX - state.startX;
    if (Math.abs(delta) > 5) state.moved = true;
    if (state.moved) rail.current.scrollLeft = state.startScroll - delta;
  };
  const endDrag = () => { drag.current.active = false; };
  // A drag must not count as a click on the tile under the pointer.
  const onClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      event.preventDefault();
      event.stopPropagation();
      drag.current.moved = false;
    }
  };

  return (
    <div className="hp-rail-wrap">
    <div
      ref={rail}
      role="region"
      aria-label="Browse shortlets by Lagos area"
      className="hm-rail hp-rail"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onClickCapture={onClickCapture}
    >
      <Link href="/stays" className="hm-rail-item hm-rail-item-all" draggable={false}>
        <span className="hm-rail-item-text">
          <b>All Lagos</b>
          <span>Island &amp; Mainland</span>
        </span>
      </Link>
      {DISCOVERY_NEIGHBOURHOODS.map(hood => (
          <Link key={hood.name} href={`/stays?area=${encodeURIComponent(hood.name)}`} className="hm-rail-item" draggable={false}>
            <img {...optimizedImageProps(hood.image)} sizes="(max-width: 640px) 120px, 280px" alt={`${hood.name}, Lagos: ${hood.subtitle}`} loading="lazy" decoding="async" draggable={false} />
            <span className="hm-rail-item-text">
              <small>Lagos {hood.corridor}</small>
              <b>{hood.name}</b>
              <span>{hood.subtitle}</span>
            </span>
          </Link>
      ))}
    </div>
    </div>
  );
}
