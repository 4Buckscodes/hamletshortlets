const TEAL = '#0f5560';
const WALL = '#f3cf9f';
const SHADE = '#d8ac76';
const GOLD = '#e6a63c';
const ROOF = '#c98a2b';
const NAVY = '#1f2a56';
const INK = '#141a30';
const CREAM = '#fff6e4';
const GLOW = '#ffe79c';

/**
 * Horatio, flat: the cream HAMLET house with the gold mic, traced from the 3D mascot (hamlet-cream-mic in the design
 * system). Always on teal, so his walls stand out on light and dark pages. `close` shows only his face, for small sizes.
 * Never mirror it: the H belongs on his right-hand wall.
 */
export function HoratioFace({ close = false }: { close?: boolean }) {
  return (
    <svg viewBox={close ? '142 14 630 630' : '2 -22 960 960'} width="100%" height="100%" aria-hidden="true" focusable="false">
      <path fill={TEAL} d="M-100-100h1200v1200H-100z" />
      {!close && (
        <g fill="none" stroke={NAVY} strokeLinecap="round">
          <path strokeWidth="54" d="M290 576Q172 588 162 492" />
          <path strokeWidth="84" d="M98 494v14" />
          <path stroke={GOLD} strokeWidth="38" d="M140 440 84 592" />
          <path strokeWidth="50" d="m84 486 44 10" />
          <circle cx="163" cy="386" r="54" fill={GOLD} stroke="none" />
          <path stroke={ROOF} strokeWidth="10" d="M114 394q50 32 98 10" />
        </g>
      )}
      <path fill={SHADE} d="M640 360h198l-34 384q-2 18-18 28L640 860z" />
      <path fill={WALL} d="M276 318 452 110l26 6 180 262v72l-10 380q-2 38-38 28L262 758z" />
      <path fill={SHADE} d="m452 104 26 40-196 196-2-34z" />
      <path fill={ROOF} d="M446 50 684 28q14-1 22 10l216 290q8 12-6 18L718 420z" />
      <path fill={GOLD} d="M434 56q14-12 26 2l256 360-14 24q-10 10-20-2L450 112 288 318l-74 26q-10 2-16-6l-12-18q-4-8 4-14z" />
      <g fill={CREAM}>
        <ellipse cx="374" cy="384" rx="44" ry="63" />
        <ellipse cx="543" cy="420" rx="47" ry="66" />
      </g>
      <g fill={INK}>
        <ellipse cx="363" cy="386" rx="30" ry="51" />
        <ellipse cx="530" cy="421" rx="33" ry="54" />
      </g>
      <g fill="#fff">
        <ellipse cx="372" cy="363" rx="11" ry="14" />
        <ellipse cx="541" cy="398" rx="12" ry="15" />
      </g>
      <g fill="none" stroke={NAVY} strokeLinecap="round">
        <path strokeWidth="17" d="M354 278q20-20 44 0M526 298q26-10 46 20" />
        <path strokeWidth={close ? 17 : 13} d="M404 482q40 56 98 24" />
      </g>
      {!close && (
        <>
          <path fill={GOLD} d="M380 800V636q0-74 62-74 58 4 58 82v178z" />
          <path fill={NAVY} d="M400 796V640q0-62 42-60 40 4 40 66v170z" />
          <path fill={GLOW} stroke={GOLD} strokeWidth="11" strokeLinejoin="round" d="m291 549 70 17-4 98-68-17zM537 611l80 19-7 108-79-23z" />
          <path fill="none" stroke={GOLD} strokeWidth="8" d="m326 558-3 98M290 598l69 17M577 621l-7 106M534 663l80 21" />
          <path fill="none" stroke={CREAM} strokeWidth="21" d="m759 488-16 154M811 460l-17 158" />
          <path fill="none" stroke={CREAM} strokeWidth="11" d="m740 492 38-14M794 464l34-12M724 652l38-16M776 626l34-14" />
          <path fill="none" stroke={GOLD} strokeWidth="15" d="m744 572 66-26" />
          <g fill="none" stroke={NAVY} strokeLinecap="round">
            <path strokeWidth="72" d="m322 744-84 26M536 806l-46 30" />
            <path strokeWidth="104" d="M226 734v50M482 814v56" />
            <path strokeWidth="56" d="M712 684q56 46 52 170" />
            <path strokeWidth="32" d="m752 860-54 6M756 872l-50 40M764 872l-12 62M776 868l26 66" />
          </g>
        </>
      )}
    </svg>
  );
}
