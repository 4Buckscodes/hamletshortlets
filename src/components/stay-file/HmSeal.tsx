'use client';

import { useEffect, useId, useRef, useState } from 'react';

/**
 * HAMLET verification seal. One per file, shown only beside a real verification claim.
 * Stamps once when it scrolls into view; static under reduced motion and in print.
 * Colours come from --hm-gold and --hm-gold-ink, so it follows the theme.
 */
export function HmSeal({
  size = 104,
  label = 'HAMLET · VERIFIED',
  sub = 'LAGOS · NG',
}: {
  size?: number;
  label?: string;
  sub?: string;
}) {
  const arcId = `hm-seal-arc-${useId().replace(/:/g, '')}`;
  const ref = useRef<HTMLDivElement>(null);
  const [stamped, setStamped] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in window)) {
      const timer = window.setTimeout(() => setStamped(true), 0);
      return () => window.clearTimeout(timer);
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setStamped(true);
          io.disconnect();
        }
      },
      { threshold: 0.55 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`sf-seal${stamped ? ' is-stamped' : ''}`}
      style={{ ['--seal-size' as string]: `${size}px` }}
      role="img"
      aria-label={`${label}, ${sub}`}
    >
      <svg className="sf-seal-ring" viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <path id={arcId} d="M17 60 A43 43 0 0 1 103 60" />
        </defs>
        <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="1.1" />
        <circle
          cx="60"
          cy="60"
          r="51.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.7"
          strokeDasharray="1.6 2.6"
          opacity="0.65"
        />
        <text className="sf-seal-arc">
          <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
            {label}
          </textPath>
        </text>
      </svg>
      <svg className="sf-seal-mark" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z" fill="currentColor" />
        <path d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z" fill="currentColor" />
        <path d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z" fill="var(--hm-gold)" />
      </svg>
      <span className="sf-seal-sub">{sub}</span>
    </div>
  );
}
