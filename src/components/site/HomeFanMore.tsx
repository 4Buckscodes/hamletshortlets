import Link from 'next/link';
import type { CSSProperties } from 'react';

/** A hand of photo cards held at the bottom and spread in an arc. It fills the empty slots at the end of the stays grid and opens all stays. */
export function HomeFanMore({ photos, span }: { photos: string[]; span: number }) {
  const shown = photos.slice(0, 5);
  if (shown.length === 0) return null;
  return (
    <Link href="/stays" className="hp-fan" style={{ gridColumn: `span ${Math.max(1, span)}` }} aria-label="See more stays in Lagos">
      <span className="hp-fan-stack" aria-hidden="true">
        {shown.map((src, i) => (
          <span key={`${src}-${i}`} className="hp-fan-card" style={{ '--i': i, '--n': shown.length } as CSSProperties}>
            <img src={src} alt="" loading="lazy" decoding="async" />
          </span>
        ))}
      </span>
      <span className="hp-fan-label"><b>See more stays</b><span>Browse all of Lagos <span aria-hidden="true">→</span></span></span>
    </Link>
  );
}
