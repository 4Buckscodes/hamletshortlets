'use client';

import { useEffect, useRef, useState } from 'react';
import './performance-charts.css';

export interface DayPoint {
  day: string;
  shares: number;
  visits: number;
}

const PAD = { top: 16, right: 26, bottom: 28, left: 34 };

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(value)));
  return Math.ceil(value / step) * step;
}

function shortDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}

/** Visits and shares per day. Zero days stay on the axis so quiet stretches are visible. */
export function ActivityChart({ points }: { points: DayPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at its real width, so the labels stay 11px on a phone instead of shrinking with the picture.
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setW(Math.max(220, Math.round(entry.contentRect.width))));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const H = W < 560 ? 180 : 240;
  const max = niceMax(Math.max(1, ...points.map(p => Math.max(p.visits, p.shares))));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const line = (pick: (p: DayPoint) => number) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join(' ');
  const area = `${line(p => p.visits)} L${x(points.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.min(7, Math.max(2, Math.floor(innerW / 64)))));
  const active = hover !== null ? points[hover] : null;

  return (
    <div className="pc-chart" ref={boxRef}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Visits and shares per day over ${points.length} days`}
        onPointerMove={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - rect.left) / rect.width;
          const index = Math.round(((ratio * W - PAD.left) / innerW) * (points.length - 1));
          setHover(Math.min(points.length - 1, Math.max(0, index)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="pc-grid" />
            <text x={PAD.left - 8} y={y(t) + 4} className="pc-axis" textAnchor="end">{Math.round(t)}</text>
          </g>
        ))}
        {points.map((p, i) =>
          (points.length - 1 - i) % labelEvery === 0 ? (
            <text key={p.day} x={x(i)} y={H - 8} className="pc-axis" textAnchor="middle">{shortDay(p.day)}</text>
          ) : null,
        )}
        <path d={area} className="pc-area" />
        <path d={line(p => p.shares)} className="pc-line-shares" />
        <path d={line(p => p.visits)} className="pc-line-visits" />
        {active && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} className="pc-cursor" />
            <circle cx={x(hover)} cy={y(active.visits)} r="4" className="pc-dot-visits" />
            <circle cx={x(hover)} cy={y(active.shares)} r="4" className="pc-dot-shares" />
          </g>
        )}
      </svg>
      {active && hover !== null && (
        <div className="pc-tip" style={{ left: `${Math.min(86, Math.max(14, (x(hover) / W) * 100))}%` }}>
          <b>{shortDay(active.day)}</b>
          <span>{active.visits} {active.visits === 1 ? 'visit' : 'visits'}</span>
          <span>{active.shares} {active.shares === 1 ? 'share' : 'shares'}</span>
        </div>
      )}
      <ul className="pc-legend">
        <li><i className="pc-key-visits" /> Link visits</li>
        <li><i className="pc-key-shares" /> Shares and copies</li>
        <li className="pc-legend-hint">Touch a day for its numbers</li>
      </ul>
    </div>
  );
}

export interface Slice {
  label: string;
  value: number;
}

const SLICE_CLASSES = ['pc-s1', 'pc-s2', 'pc-s3', 'pc-s4'];

/** How the partner shared: a donut with the counts beside it. */
export function ShareDonut({ slices, centre }: { slices: Slice[]; centre: string }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="pc-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={`${total} shares by type`}>
        <circle cx="70" cy="70" r={R} className="pc-donut-track" />
        {total > 0 &&
          slices.map((slice, i) => {
            if (slice.value <= 0) return null;
            const length = (slice.value / total) * C;
            const node = (
              <circle
                key={slice.label}
                cx="70"
                cy="70"
                r={R}
                className={`pc-donut-slice ${SLICE_CLASSES[i % SLICE_CLASSES.length]}`}
                strokeDasharray={`${Math.max(length - 2, 0)} ${C - Math.max(length - 2, 0)}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            );
            offset += length;
            return node;
          })}
        <text x="70" y="68" textAnchor="middle" className="pc-donut-num">{total}</text>
        <text x="70" y="86" textAnchor="middle" className="pc-donut-cap">{centre}</text>
      </svg>
      <ul>
        {slices.map((slice, i) => (
          <li key={slice.label}>
            <i className={SLICE_CLASSES[i % SLICE_CLASSES.length]} />
            <span>{slice.label}</span>
            <b>{total > 0 ? `${Math.round((slice.value / total) * 100)}%` : '0%'} · {slice.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Change against the period before. Null when neither period has anything to compare. */
export function deltaLabel(current: number, previous: number | null): { text: string; tone: 'up' | 'down' | 'flat' } | null {
  if (previous === null) return null;
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return { text: 'New this period', tone: 'up' };
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) < 0.05) return { text: 'Level with before', tone: 'flat' };
  return { text: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`, tone: pct > 0 ? 'up' : 'down' };
}
