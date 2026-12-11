'use client';

import { hostedVideoDelivery, type TourVideo } from '@/lib/tourVideo';

/**
 * Plays a HAMLET-hosted tour video with the browser's own player. Nothing downloads but the small
 * poster frame until someone presses play (preload none), which keeps pages light on mobile data.
 * Renders nothing for other providers or when hosting is not configured.
 */
export function HostedVideoPlayer({
  video,
  title,
  className = '',
}: {
  video: TourVideo;
  title: string;
  className?: string;
}) {
  const delivery = hostedVideoDelivery(video, 'player');
  if (!delivery) return null;
  return (
    <video
      controls
      playsInline
      preload="none"
      poster={delivery.poster}
      aria-label={`Video tour: ${title}`}
      data-testid="hosted-video"
      className={`aspect-video w-full rounded-2xl bg-ink-950 object-contain ${className}`}
    >
      {delivery.sources.map(source => (
        <source key={source.src} src={source.src} type={source.type} />
      ))}
    </video>
  );
}
