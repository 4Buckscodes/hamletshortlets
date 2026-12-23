'use client';

import { useEffect, useState } from 'react';

const SEEN = 'hm-horatio-hello';

/** Phones and tablets: Horatio floats at the bottom corner. He steps aside for the support band, which offers him too. */
export function HoratioButton({ onClick }: { onClick: () => void }) {
  const [hello, setHello] = useState(false);
  const [away, setAway] = useState(false);
  const [tucked, setTucked] = useState(false);

  // His name shows beside him for a few seconds, once per visit.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN)) return;
      sessionStorage.setItem(SEEN, '1');
    } catch {
      return;
    }
    const show = window.setTimeout(() => setHello(true), 0);
    const hide = window.setTimeout(() => setHello(false), 4500);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  // Browsing down, he slips behind the edge and peeks out, so prices stay readable. Scrolling up brings him back.
  // From the support band to the end of the page he is gone, however the visitor got there.
  useEffect(() => {
    let last = window.scrollY;
    const place = () => {
      // Looked up each time: while a page streams in, its loading version has a band too, and so does its hidden copy.
      // A hidden band measures as the top of the screen, which would send him away for no reason.
      const band = [...document.querySelectorAll('#support')].find(el => el.getClientRects().length > 0);
      setAway(band ? band.getBoundingClientRect().top < window.innerHeight : false);
      const y = window.scrollY;
      if (Math.abs(y - last) < 12) return;
      setTucked(y > last && y > 120);
      last = y;
    };
    place();
    // Pictures and lists above the band change the height of the page, so scrolling is not the only cue.
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    resized?.observe(document.body);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => {
      resized?.disconnect();
      window.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
  }, []);

  return (
    <button type="button" className="ho-fab" onClick={onClick} aria-haspopup="dialog" data-hello={hello || undefined} data-away={away || undefined} data-tucked={tucked || undefined}>
      <span className="ho-fab-name">Ask Horatio</span>
      <span className="ho-fab-disc" aria-hidden="true" />
      {/* Small and fixed in size. Never fetched on desktop, where the button is not shown. */}
      <img src="/images/horatio-3d-240.webp" alt="" width={80} height={80} loading="lazy" decoding="async" />
    </button>
  );
}
