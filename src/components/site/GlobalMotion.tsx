'use client';

import { useEffect } from 'react';
import { whenVisitorActs } from '@/lib/browser-supabase-lazy';
import type { gsap as Gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerPlugin } from 'gsap/ScrollTrigger';

const REVEAL_SELECTOR = '[data-hamlet-reveal]';

/**
 * The one scroll-triggered motion on the site: content below the fold settles in with a short
 * fade and a small rise, in batches so a row of stays arrives together. Content that is already
 * on screen is never hidden, and visitors who ask for reduced motion get a fade only.
 * The hero photo also moves a few pixels slower than the page inside its frame.
 */
export function GlobalMotion() {
  useEffect(() => {
    // GSAP is only needed once the page is interactive, so it loads as a separate chunk after first paint
    // instead of weighing down the initial JavaScript.
    let cancelled = false;
    let teardown: (() => void) | undefined;
    const start = (gsap: typeof Gsap, ScrollTrigger: typeof ScrollTriggerPlugin) => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    // Visitors who ask for reduced motion (many phones do by default, or when saving battery) still get a soft fade, with no movement.
    const build = (rise: number) => () => {
      const seen = new WeakSet<Element>();
      // Watches what is really on screen. Remembered scroll positions go stale when a filter or sort
      // moves a card up without scrolling, which left that card invisible.
      const entering = new IntersectionObserver(entries => {
        const batch = entries.filter(entry => entry.isIntersecting).map(entry => entry.target);
        if (!batch.length) return;
        batch.forEach(node => entering.unobserve(node));
        gsap.to(batch, { opacity: 1, y: 0, duration: rise ? 0.4 : 0.5, ease: 'power2.out', stagger: 0.07, overwrite: true, clearProps: 'transform,opacity' });
      }, { rootMargin: '0px 0px -8% 0px' });
      const arm = (scope: ParentNode) => {
        const fresh = Array.from(scope.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)).filter(node => !seen.has(node));
        const below = fresh.filter(node => node.getBoundingClientRect().top > window.innerHeight * 0.92);
        fresh.forEach(node => seen.add(node));
        if (!below.length) return;
        gsap.set(below, rise ? { opacity: 0, y: rise } : { opacity: 0 });
        below.forEach(node => entering.observe(node));
      };

      arm(document);

      const parallax = rise ? document.querySelector<HTMLElement>('[data-hero-parallax]') : null;
      const heroImg = parallax?.querySelector('img');
      if (parallax && heroImg && window.matchMedia('(min-width: 901px)').matches) {
        gsap.fromTo(
          heroImg,
          { yPercent: -3, scale: 1.08 },
          { yPercent: 3, scale: 1.08, ease: 'none', scrollTrigger: { trigger: parallax, start: 'top 80%', end: 'bottom top', scrub: true } },
        );
      }

      // Client navigation and streamed content add sections after mount.
      const mutations = new MutationObserver(records => {
        records.forEach(record => record.addedNodes.forEach(node => {
          if (node instanceof HTMLElement) arm(node);
        }));
      });
      mutations.observe(document.body, { childList: true, subtree: true });

      return () => {
        mutations.disconnect();
        entering.disconnect();
        document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(node => gsap.set(node, { clearProps: 'all' }));
      };
    };
    mm.add('(prefers-reduced-motion: no-preference)', build(14));
    mm.add('(prefers-reduced-motion: reduce)', build(0));

    return () => mm.revert();
    };
    const load = () => {
      void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([core, trigger]) => {
        if (!cancelled) teardown = start(core.gsap, trigger.ScrollTrigger);
      });
    };
    // The reveals only hide content that is below the fold, so nothing is lost by waiting for the first scroll or tap.
    const cancelLoad = whenVisitorActs(load);
    return () => {
      cancelled = true;
      cancelLoad();
      teardown?.();
    };
  }, []);

  return null;
}
