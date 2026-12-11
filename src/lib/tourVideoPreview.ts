// Rules for the short silent video preview on stay cards.
//
// The preview is a nice-to-have: it must never cost a guest data they did not choose to spend, move
// things for someone who asked for less motion, or get in the way of the photo underneath.

import { hostedVideoDelivery, toTourVideo, type TourVideo } from '@/lib/tourVideo';

export interface PlaybackEnvironment {
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
  /** The browser's data-saver setting (Network Information API). */
  saveData: boolean;
  /** 'slow-2g' | '2g' | '3g' | '4g' when the browser reports it. */
  effectiveType?: string | null;
}

/** Whether a card preview may autoplay. Unknown connection types are allowed (most browsers). */
export function previewPlaybackAllowed(env: PlaybackEnvironment): boolean {
  if (env.reducedMotion || env.saveData) return false;
  return env.effectiveType !== 'slow-2g' && env.effectiveType !== '2g';
}

/** Reads the visitor's settings in the browser. */
export function readPlaybackEnvironment(): PlaybackEnvironment {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return {
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: Boolean(connection?.saveData),
    effectiveType: connection?.effectiveType ?? null,
  };
}

/** Calls back when the visitor changes motion or data-saver settings (so a preview can stop). */
export function subscribePlaybackEnvironment(onChange: () => void): () => void {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = (navigator as Navigator & {
    connection?: EventTarget;
  }).connection;
  motion.addEventListener('change', onChange);
  connection?.addEventListener('change', onChange);
  return () => {
    motion.removeEventListener('change', onChange);
    connection?.removeEventListener('change', onChange);
  };
}

/**
 * The listing's tour video when it has a valid one that guests can actually watch. A HAMLET-hosted
 * video only counts while hosting is configured, so a card never promises a video it cannot play.
 */
export function stayTourVideo(
  stay: { tour_video_provider?: string | null; tour_video_id?: string | null },
  cloudName?: string | null,
): TourVideo | null {
  const video = toTourVideo(stay.tour_video_provider, stay.tour_video_id);
  if (!video) return null;
  if (video.provider === 'cloudinary' && !hostedVideoDelivery(video, 'preview', cloudName)) return null;
  return video;
}
