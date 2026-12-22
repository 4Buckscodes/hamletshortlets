'use client';

import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { HoratioMark } from './Horatio';
import { WhatsAppIcon } from './WhatsAppIcon';
import { lagosClock, type LagosClock } from '@/lib/lagosClock';
import { GUEST_WHATSAPP_MESSAGE, hamletWhatsAppUrl } from '@/lib/whatsapp';
import './support-band.css';

const TEAM_ROUTES = [
  { title: 'Guests', note: 'Find a stay or get help with a booking', message: GUEST_WHATSAPP_MESSAGE },
  { title: 'Owners and managers', note: 'List or manage your shortlet', message: 'Hello HAMLET, I own or manage a shortlet and would like to list or manage it on HAMLET.' },
  { title: 'Agents and partners', note: 'Join the partner network', message: 'Hello HAMLET, I am a real estate or shortlet agent interested in joining the HAMLET partner network.' },
] as const;

/** Who to talk to, on every page above the footer. `quiet` drops the skyline on account and partner pages. */
export function SupportBand({ onAskHoratio, quiet = false }: { onAskHoratio: () => void; quiet?: boolean }) {
  const [clock, setClock] = useState<LagosClock | null>(null);

  // Read after mount: the server's minute would not match the visitor's.
  useEffect(() => {
    const tick = () => setClock(lagosClock());
    tick();
    const timer = window.setInterval(tick, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="sb" aria-labelledby="support-title" id="support" data-night={clock?.night || undefined} data-quiet={quiet || undefined}>
      <div className="hm-shell sb-inner">
        <div className="sb-copy">
          <h2 id="support-title">How can we help?</h2>
          <p>Message our team on WhatsApp, or ask Horatio for a quick answer.</p>
          <p className="sb-clock">{clock ? <>It’s <b>{clock.time}</b> in Lagos</> : '\u00a0'}</p>
        </div>
        <ul className="sb-routes">
          {TEAM_ROUTES.map(route => (
            <li key={route.title}>
              <a href={hamletWhatsAppUrl(route.message)} target="_blank" rel="noopener noreferrer">
                <span className="sb-icon"><WhatsAppIcon size={20} /></span>
                <span className="sb-text"><b>{route.title}</b><span>{route.note}</span></span>
                <span className="hm-sr-only"> on WhatsApp (opens in a new tab)</span>
                <ArrowRight size={18} aria-hidden="true" />
              </a>
            </li>
          ))}
          <li>
            <button type="button" onClick={onAskHoratio} aria-haspopup="dialog">
              <span className="sb-icon"><HoratioMark size={26} /></span>
              <span className="sb-text"><b>Ask Horatio</b><span>Areas, prices and how booking works</span></span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
      {!quiet && <LagosSkyline />}
    </section>
  );
}

// x, width, height of each building, measured up from the waterline.
const TOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 46, 44], [50, 30, 72], [84, 52, 56], [140, 26, 96], [170, 44, 64], [218, 34, 84], [256, 56, 48], [316, 28, 70], [348, 48, 40],
  [812, 44, 38], [860, 30, 66], [894, 50, 52], [948, 28, 104], [980, 40, 76], [1024, 54, 58], [1082, 30, 90], [1116, 46, 66], [1166, 34, 46],
];
const WATER = 124;
const PYLON = 600;
const DECK = 106;

/** Lagos at the water: Island towers either side of the Lekki-Ikoyi Link Bridge. The windows light up when it is night there. */
function LagosSkyline() {
  return (
    <svg className="sb-skyline" viewBox="0 0 1200 140" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {TOWERS.map(([x, w, h], t) => (
        <g key={x}>
          <rect className="sb-tower" x={x} y={WATER - h} width={w} height={h} />
          {Array.from({ length: Math.floor((h - 12) / 12) * Math.floor((w - 6) / 9) }, (_, i) => {
            const columns = Math.floor((w - 6) / 9);
            const lit = (t * 7 + i * 5 + (i % 3) * 4) % 11;
            return (
              <rect
                key={i}
                className="sb-window"
                data-lit={lit < 4 || undefined}
                data-blink={lit === 1 || undefined}
                style={lit === 1 ? { animationDelay: `${-((t * 3 + i) % 13)}s` } : undefined}
                x={x + 5 + (i % columns) * 9}
                y={WATER - h + 8 + Math.floor(i / columns) * 12}
                width={4}
                height={5}
              />
            );
          })}
        </g>
      ))}
      <path className="sb-bridge" d={`M396 ${DECK}H812 M${PYLON - 7} ${WATER}L${PYLON} 10L${PYLON + 7} ${WATER}`} />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} className="sb-cable" d={`M${PYLON} ${18 + i * 6}L${PYLON - 190 + i * 19} ${DECK} M${PYLON} ${18 + i * 6}L${PYLON + 190 - i * 19} ${DECK}`} />
      ))}
      <circle className="sb-beacon" cx={PYLON} cy={8} r={2.6} />
      <path className="sb-water" d={`M0 ${WATER}H1200`} />
    </svg>
  );
}
