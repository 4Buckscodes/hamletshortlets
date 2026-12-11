// Optional listing tour video (YouTube, Vimeo, Instagram, or a HAMLET-hosted upload).
//
// Safety model: partners paste a link, we recognise a small allowlist of sites and keep ONLY a
// validated provider + id. The embed/watch URLs are rebuilt from those, so an arbitrary URL can
// never reach an iframe or a link on a listing. The same formats are enforced in the database.
//
// 'cloudinary' is a HAMLET-hosted upload. Its id is a public id inside HAMLET's own folder
// (hamlet/tours/<token>), so it can only ever resolve to a file in HAMLET's media account. It is
// never created from a pasted link: the database only lets HAMLET staff attach one until the
// signed-upload route exists, and delivery links are rebuilt from the id and the configured
// cloud name (NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME). Without that setting hosted videos stay hidden.

export type TourVideoProvider = 'youtube' | 'vimeo' | 'instagram' | 'cloudinary';

export interface TourVideo {
  provider: TourVideoProvider;
  id: string;
}

export const TOUR_VIDEO_PROVIDERS: ReadonlyArray<TourVideoProvider> = ['youtube', 'vimeo', 'instagram', 'cloudinary'];

export const TOUR_VIDEO_PROVIDER_LABEL: Record<TourVideoProvider, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  instagram: 'Instagram',
  cloudinary: 'HAMLET',
};

// id formats (mirrored by the check constraint in the database migration):
//   youtube   11 chars                           dQw4w9WgXcQ
//   vimeo     digits, optional ":<hash>" for     76979871   or   76979871:a1b2c3d4e5
//             unlisted videos
//   instagram "<p|reel|tv>:<shortcode>"          reel:C8abc123XyZ
//   cloudinary hamlet/tours/<8-40 chars>          hamlet/tours/ab12CD34ef
const ID_PATTERNS: Record<TourVideoProvider, RegExp> = {
  youtube: /^[A-Za-z0-9_-]{11}$/,
  vimeo: /^[0-9]{5,12}(:[a-f0-9]{6,16})?$/,
  instagram: /^(p|reel|tv):[A-Za-z0-9_-]{6,30}$/,
  cloudinary: /^hamlet\/tours\/[A-Za-z0-9_-]{8,40}$/,
};

export function isValidTourVideo(provider: unknown, id: unknown): boolean {
  return (
    typeof provider === 'string' &&
    typeof id === 'string' &&
    (TOUR_VIDEO_PROVIDERS as ReadonlyArray<string>).includes(provider) &&
    ID_PATTERNS[provider as TourVideoProvider].test(id)
  );
}

/** Narrow unknown database values to a TourVideo, or null. */
export function toTourVideo(provider: unknown, id: unknown): TourVideo | null {
  return isValidTourVideo(provider, id)
    ? { provider: provider as TourVideoProvider, id: id as string }
    : null;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'instagr.am', 'www.instagr.am']);

function parseUrl(raw: string): URL | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function parseYouTube(url: URL): TourVideo | null {
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  let candidate: string | null = null;
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = parts[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (parts[0] === 'watch') candidate = url.searchParams.get('v');
    else if (['shorts', 'live', 'embed', 'v'].includes(parts[0] ?? '')) candidate = parts[1] ?? null;
  }
  return candidate && ID_PATTERNS.youtube.test(candidate) ? { provider: 'youtube', id: candidate } : null;
}

function parseVimeo(url: URL): TourVideo | null {
  const host = url.hostname.toLowerCase();
  if (!VIMEO_HOSTS.has(host)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  let idPart: string | undefined;
  let hash: string | null = url.searchParams.get('h');

  if (host === 'player.vimeo.com') {
    if (parts[0] === 'video') idPart = parts[1];
  } else if (parts[0] === 'channels' || parts[0] === 'groups') {
    // vimeo.com/channels/<name>/<id>  and  vimeo.com/groups/<name>/videos/<id>
    idPart = parts[0] === 'groups' ? parts[3] : parts[2];
  } else {
    idPart = parts[0];
    // Unlisted videos: vimeo.com/<id>/<hash>
    if (!hash && parts[1] && /^[a-f0-9]{6,16}$/.test(parts[1])) hash = parts[1];
  }

  if (!idPart || !/^[0-9]{5,12}$/.test(idPart)) return null;
  if (hash && !/^[a-f0-9]{6,16}$/.test(hash)) hash = null;
  return { provider: 'vimeo', id: hash ? `${idPart}:${hash}` : idPart };
}

function parseInstagram(url: URL): TourVideo | null {
  if (!INSTAGRAM_HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  // /p/<code>, /reel/<code>, /reels/<code>, /tv/<code>, and /<username>/p|reel/<code>
  const at = parts.findIndex(part => ['p', 'reel', 'reels', 'tv'].includes(part));
  if (at < 0 || at > 1) return null;
  const kind = parts[at] === 'reels' ? 'reel' : parts[at];
  const code = parts[at + 1];
  if (!code) return null;
  const id = `${kind}:${code}`;
  return ID_PATTERNS.instagram.test(id) ? { provider: 'instagram', id } : null;
}

// Delivery links we build ourselves: https://res.cloudinary.com/<cloud>/video/upload/<transforms>/hamlet/tours/<token>.<ext>
// Parsing them back lets the edit form round-trip a hosted video it pre-fills. Only the id is kept;
// the cloud name in a pasted link is ignored, so every rebuilt link points at HAMLET's own account.
const HOSTED_DELIVERY_PATH =
  /^\/[a-z0-9_-]+\/video\/upload\/(?:[^/]+\/)*(hamlet\/tours\/[A-Za-z0-9_-]{8,40})(?:\.[a-z0-9]{2,4})?$/;

function parseHostedVideo(url: URL): TourVideo | null {
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
  const match = HOSTED_DELIVERY_PATH.exec(url.pathname);
  return match && ID_PATTERNS.cloudinary.test(match[1]) ? { provider: 'cloudinary', id: match[1] } : null;
}

/**
 * Recognises a YouTube, Vimeo or Instagram (post / reel) link, or a bare 11-char YouTube id.
 * A HAMLET-hosted delivery link is also recognised so an existing hosted video survives an edit;
 * the database still decides who may attach one.
 * Returns null for empty input, any other site, profile pages, or malformed ids.
 */
export function parseTourVideo(input: unknown): TourVideo | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw) return null;
  if (ID_PATTERNS.youtube.test(raw)) return { provider: 'youtube', id: raw };

  const url = parseUrl(raw);
  if (!url) return null;
  return parseYouTube(url) ?? parseVimeo(url) ?? parseInstagram(url) ?? parseHostedVideo(url);
}

/** Cloud name for HAMLET-hosted videos, or null when hosting is not configured. */
export function hostedVideoCloudName(): string | null {
  const raw = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim().toLowerCase();
  return raw && /^[a-z0-9_-]{2,60}$/.test(raw) ? raw : null;
}

export type HostedVideoVariant = 'player' | 'preview';

export interface HostedVideoDelivery {
  /** Best format first. The browser plays the first source it supports. */
  sources: Array<{ src: string; type: string }>;
  /** First frame of the video, shown before it plays. */
  poster: string;
}

// player: the full tour. preview: a short, silent, low-quality clip for listing cards.
const HOSTED_TRANSFORMS: Record<HostedVideoVariant, string> = {
  player: 'w_1280,c_limit,q_auto',
  preview: 'w_640,c_limit,q_auto:low,du_8,ac_none',
};

function hostedUrl(cloud: string, transform: string, id: string, ext: string): string {
  return `https://res.cloudinary.com/${cloud}/video/upload/${transform}/${id}.${ext}`;
}

/**
 * Delivery links for a HAMLET-hosted video, rebuilt from the validated id and the cloud name.
 * Null for other providers, an invalid id, or when hosting is not configured. `cloudName` is only
 * passed in tests.
 */
export function hostedVideoDelivery(
  video: TourVideo,
  variant: HostedVideoVariant = 'player',
  cloudName: string | null = hostedVideoCloudName(),
): HostedVideoDelivery | null {
  if (video.provider !== 'cloudinary' || !ID_PATTERNS.cloudinary.test(video.id) || !cloudName) return null;
  const transform = HOSTED_TRANSFORMS[variant];
  return {
    sources: [
      { src: hostedUrl(cloudName, `${transform},vc_vp9`, video.id, 'webm'), type: 'video/webm; codecs="vp9"' },
      { src: hostedUrl(cloudName, `${transform},vc_h264`, video.id, 'mp4'), type: 'video/mp4' },
    ],
    poster: hostedUrl(cloudName, `so_0,${transform.split(',').filter(part => /^(w|c)_/.test(part)).join(',')},q_auto`, video.id, 'jpg'),
  };
}

/** Embeddable iframe URL, rebuilt from the validated id only. Null for HAMLET-hosted videos (no iframe). */
export function tourVideoEmbedUrl(video: TourVideo): string | null {
  switch (video.provider) {
    case 'youtube':
      // Privacy-enhanced domain: no tracking cookies until the visitor plays the video.
      return `https://www.youtube-nocookie.com/embed/${video.id}?rel=0&modestbranding=1&autoplay=1`;
    case 'vimeo': {
      const [id, hash] = video.id.split(':');
      return `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${hash ? `&h=${hash}` : ''}`;
    }
    case 'instagram': {
      const [kind, code] = video.id.split(':');
      return `https://www.instagram.com/${kind}/${code}/embed`;
    }
    case 'cloudinary':
      return null;
  }
}

/**
 * Canonical public page for the video (used for "Watch on …" links and the edit form). For a
 * HAMLET-hosted video this is the MP4 file itself; null when hosting is not configured.
 */
export function tourVideoWatchUrl(video: TourVideo): string | null {
  switch (video.provider) {
    case 'youtube':
      return `https://www.youtube.com/watch?v=${video.id}`;
    case 'vimeo': {
      const [id, hash] = video.id.split(':');
      return hash ? `https://vimeo.com/${id}/${hash}` : `https://vimeo.com/${id}`;
    }
    case 'instagram': {
      const [kind, code] = video.id.split(':');
      return `https://www.instagram.com/${kind}/${code}/`;
    }
    case 'cloudinary': {
      const delivery = hostedVideoDelivery(video, 'player');
      return delivery ? delivery.sources[delivery.sources.length - 1].src : null;
    }
  }
}

/** YouTube has a keyless thumbnail and HAMLET-hosted videos have a poster frame; other providers get a branded placeholder. */
export function tourVideoThumbnailUrl(video: TourVideo): string | null {
  if (video.provider === 'cloudinary') return hostedVideoDelivery(video, 'player')?.poster ?? null;
  return video.provider === 'youtube' ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : null;
}

/**
 * What the listing form's video box holds for an existing video. Always parses back to the same
 * video, so saving an unchanged form never clears or changes it. For a HAMLET-hosted video the
 * box is hidden behind a preview card, so this is a stand-in link that is never shown or followed
 * (the real delivery link needs the cloud name, which may not be configured).
 */
export function tourVideoFormValue(video: TourVideo): string {
  return tourVideoWatchUrl(video) ?? `https://res.cloudinary.com/hamlet/video/upload/${video.id}`;
}
