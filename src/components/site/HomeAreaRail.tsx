'use client';

import Link from 'next/link';
import { optimizedImageProps } from '@/lib/optimizedImage';
import { useRef } from 'react';
import { DISCOVERY_NEIGHBOURHOODS } from '@/lib/discovery';

/**
 * Lagos areas as photo tiles under the homepage search. Each tile opens the stays page for that area.
 * Touch screens scroll it with a swipe; with a mouse it can be dragged sideways as well.
 */
export function HomeAreaRail({ selected, onSelect }: { selected?: string; onSelect?: (area: string) => void } = {}) {
  // With onSelect the tiles filter the page they sit on (stays page). Without it they are links (homepage).
  const filtering = typeof onSelect === 'function';
  const current = (selected ?? '').trim().toLowerCase();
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
      <Tile
        filtering={filtering}
        href="/stays"
        pressed={!current}
        onPick={() => onSelect?.('')}
        className="hm-rail-item hm-rail-item-all"
      >
        <span className="hm-rail-item-text">
          <b>All Lagos</b>
          <span>Island &amp; Mainland</span>
        </span>
      </Tile>
      {DISCOVERY_NEIGHBOURHOODS.map(hood => {
        const isCurrent = current === hood.name.toLowerCase();
        return (
          <Tile
            key={hood.name}
            filtering={filtering}
            href={`/stays?area=${encodeURIComponent(hood.name)}`}
            pressed={isCurrent}
            onPick={() => onSelect?.(isCurrent ? '' : hood.name)}
            className="hm-rail-item"
          >
            <img {...optimizedImageProps(hood.image)} sizes="(max-width: 640px) 120px, 280px" alt="" loading="lazy" decoding="async" draggable={false} />
            <span className="hm-rail-item-text">
              <small>Lagos {hood.corridor}</small>
              <b>{hood.name}</b>
              <span>{hood.subtitle}</span>
            </span>
          </Tile>
        );
      })}
    </div>
    </div>
  );
}

function Tile({ filtering, href, pressed, onPick, className, children }: { filtering: boolean; href: string; pressed: boolean; onPick: () => void; className: string; children: React.ReactNode }) {
  if (filtering) {
    return <button type="button" aria-pressed={pressed} onClick={onPick} className={className}>{children}</button>;
  }
  return <Link href={href} className={className} draggable={false}>{children}</Link>;
}
