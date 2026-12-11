'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { hostedVideoDelivery, type TourVideo } from '@/lib/tourVideo';
import {
  previewPlaybackAllowed,
  readPlaybackEnvironment,
  subscribePlaybackEnvironment,
} from '@/lib/tourVideoPreview';

/**
 * A short, silent, low-quality clip that plays over a stay card's photo while the card is on screen.
 *
 * Built to be cheap and easy to ignore:
 * - Nothing is downloaded until the card has been at least 60% visible, and the server renders no
 *   video at all (the first paint is just the photo).
 * - Off for visitors who asked for less motion, turned on data saver, or are on a 2G connection.
 * - It sits invisible until it is really playing, so a clip that fails to load leaves the photo.
 * - It pauses when the card scrolls away or the guest steps to another photo.
 * - Clicks pass through to the card link underneath.
 *
 * With no photo at all (`hasPhoto` false) the clip's first frame is the card image instead.
 */
export function StayCardVideoPreview({
  video,
  active,
  hasPhoto,
}: {
  video: TourVideo;
  /** False while another photo is showing: the clip steps aside. */
  active: boolean;
  hasPhoto: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const delivery = hostedVideoDelivery(video, 'preview');

  // The visitor's settings. The server always says "no", so the first paint is just the photo.
  const allowed = useSyncExternalStore(
    subscribePlaybackEnvironment,
    () => previewPlaybackAllowed(readPlaybackEnvironment()),
    () => false,
  );

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || !allowed || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting) && (entry?.intersectionRatio ?? 0) >= 0.6;
        setInView(visible);
        if (visible) setArmed(true);
      },
      { threshold: [0, 0.6] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [allowed]);

  const shouldPlay = allowed && inView && active;
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (shouldPlay) {
      void element.play().catch(() => {
        /* autoplay refused: the photo stays */
      });
    } else {
      element.pause();
    }
  }, [shouldPlay, armed]);

  if (!delivery) return null;

  return (
    <div
      ref={wrapRef}
      className="pointer-events-none absolute inset-0"
      aria-hidden="true"
      data-testid="stay-card-video-preview"
    >
      {!hasPhoto && (
        <img src={delivery.poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      )}
      {allowed && armed && (
        <video
          ref={videoRef}
          muted
          loop
          playsInline
          preload="none"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onError={() => setPlaying(false)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            playing && shouldPlay ? 'opacity-100' : hasPhoto ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {delivery.sources.map(source => (
            <source key={source.src} src={source.src} type={source.type} />
          ))}
        </video>
      )}
    </div>
  );
}
