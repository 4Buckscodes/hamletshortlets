'use client';
import { useEffect, useRef } from 'react';

/** Soft layered shapes behind the hero. On devices with a mouse they drift a few pixels as it moves, each layer by a different amount, for a feeling of depth. Transforms only, so it costs next to nothing. */
export function HeroDepth() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = ref.current;
    const hero = layer?.parentElement;
    if (!layer || !hero) return;
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = hero.getBoundingClientRect();
        const x = ((event.clientX - box.left) / box.width - 0.5) * 2;
        const y = ((event.clientY - box.top) / box.height - 0.5) * 2;
        layer.style.setProperty('--px', x.toFixed(3));
        layer.style.setProperty('--py', y.toFixed(3));
      });
    };
    const reset = () => { layer.style.setProperty('--px', '0'); layer.style.setProperty('--py', '0'); };
    hero.addEventListener('pointermove', move, { passive: true });
    hero.addEventListener('pointerleave', reset);
    return () => { cancelAnimationFrame(frame); hero.removeEventListener('pointermove', move); hero.removeEventListener('pointerleave', reset); };
  }, []);
  return (
    <div ref={ref} className="hp-depth" aria-hidden="true">
      <span className="hp-depth-orb hp-depth-gold" />
      <span className="hp-depth-orb hp-depth-navy" />
      <span className="hp-depth-orb hp-depth-light" />
      <span className="hp-depth-ring" />
    </div>
  );
}
