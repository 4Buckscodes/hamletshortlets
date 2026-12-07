'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Thin progress line shown while a client-side page change is loading.
 * Starts on a click on an internal link, finishes when the path changes.
 * Pure DOM + CSS so it adds no re-renders; hidden for reduced-motion in CSS.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const start = () => {
      window.clearTimeout(timer.current);
      el.dataset.state = 'run';
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const a = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start();
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const el = bar.current;
    if (!el || el.dataset.state !== 'run') return;
    el.dataset.state = 'done';
    timer.current = window.setTimeout(() => {
      el.dataset.state = 'idle';
    }, 450);
  }, [pathname]);

  return <div ref={bar} className="hm-route-progress" data-state="idle" aria-hidden="true" />;
}
