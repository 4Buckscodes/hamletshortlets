'use client';
import { optimizedImageProps } from '@/lib/optimizedImage';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

/** A hand of photo cards held at the bottom. Stacked at first, they flip out into an arc when the tile scrolls into view. The tile fills the empty slots at the end of the stays grid and opens all stays. */
export function HomeFanMore({ photos, span }: { photos: string[]; span: number }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (typeof IntersectionObserver === 'undefined') { setOpen(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setOpen(true); observer.disconnect(); }
    }, { threshold: 0.35 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const shown = photos.slice(0, 5);
  if (shown.length === 0) return null;
  return (
    <Link ref={ref} href="/stays" className="hp-fan" data-hamlet-reveal="" data-open={open ? 'true' : 'false'} style={{ gridColumn: `span ${Math.max(1, span)}` }} aria-label="See more shortlets in Lagos">
      <span className="hp-fan-stack" aria-hidden="true">
        {shown.map((src, i) => (
          <span key={`${src}-${i}`} className="hp-fan-card" style={{ '--i': i, '--n': shown.length } as CSSProperties}>
            <img {...optimizedImageProps(src)} alt="" loading="lazy" decoding="async" fetchPriority="low" />
          </span>
        ))}
      </span>
      <span className="hp-fan-label"><b>See more shortlets</b><span>Browse all of Lagos <span aria-hidden="true">→</span></span></span>
    </Link>
  );
}
