export function HamletMark({
  size = 34,
  light = false,
  contained = false,
}: {
  size?: number;
  light?: boolean;
  contained?: boolean;
}) {
  const stemFill = contained || light ? '#F4F3EF' : 'var(--hm-logo-stem, #0E1F3B)';
  const barFill = contained || light ? '#D4B268' : '#B8923A';

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
      {contained && <rect x="2" y="2" width="60" height="60" rx="12" fill="#0E1F3B" />}
      <text x="32" y="51" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="58" fontWeight="600" fill={stemFill}>
        H
      </text>
      <rect x="15" y="29" width="34" height="4" rx="1" fill={barFill} />
    </svg>
  );
}

export function HamletWordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <HamletMark size={34} light={light} />
      <span className={`font-display text-[20px] sm:text-[22px] ${light ? 'text-white' : 'text-ink-900'}`}>HAMLET</span>
    </span>
  );
}
