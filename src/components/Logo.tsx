/**
 * HAMLET mark: a house silhouette with the H cut into it ("Home H").
 * Hamlet means a small cluster of homes; the gold bar is the threshold between the two stems.
 * Below ~26px a heavier cut of the H is used so the bar and stems survive at favicon sizes.
 */
export function HamletMark({
  size = 34,
  light = false,
  contained = false,
}: {
  size?: number;
  light?: boolean;
  contained?: boolean;
}) {
  // The house and H follow theme tokens so the mark stays visible on both the light and dark header and footer.
  const houseFill = contained || light ? '#F4F3EF' : 'var(--hm-logo-stem, #0E1F3B)';
  const cutFill = contained || light ? '#0E1F3B' : 'var(--hm-logo-cut, #F4F3EF)';
  const barFill = contained || light ? '#B8923A' : 'var(--hm-logo-bar, #D4B268)';
  const small = size < 26;
  const stemW = small ? 8 : 7;
  const leftX = small ? 17 : 19;
  const rightX = small ? 39 : 38;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
      {contained && <rect x="2" y="2" width="60" height="60" rx="14" fill="#0E1F3B" />}
      <g transform={contained ? 'translate(9.6 9.6) scale(0.7)' : undefined}>
        <path
          d="M32 4.5 59 24.5V55a4.5 4.5 0 0 1-4.5 4.5H9.5A4.5 4.5 0 0 1 5 55V24.5Z"
          style={{ fill: houseFill, stroke: houseFill }}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x={leftX} y="25" width={stemW} height="27" style={{ fill: cutFill }} />
        <rect x={rightX} y="25" width={stemW} height="27" style={{ fill: cutFill }} />
        <rect x={leftX + stemW - 0.5} y="35" width={rightX - leftX - stemW + 1} height="7" style={{ fill: barFill }} />
      </g>
    </svg>
  );
}

export function HamletWordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <HamletMark size={30} light={light} />
      <span className={`font-sans font-extrabold tracking-[0.08em] text-[19px] sm:text-[21px] ${light ? 'text-white' : 'text-ink-900'}`}>HAMLET</span>
    </span>
  );
}
