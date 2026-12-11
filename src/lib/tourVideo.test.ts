import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hostedVideoCloudName,
  hostedVideoDelivery,
  isValidTourVideo,
  parseTourVideo,
  toTourVideo,
  tourVideoEmbedUrl,
  tourVideoFormValue,
  tourVideoThumbnailUrl,
  tourVideoWatchUrl,
} from './tourVideo';

const YT = 'dQw4w9WgXcQ';

describe('parseTourVideo: YouTube', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${YT}`],
    [`https://youtube.com/watch?v=${YT}&t=42s&list=PLx`],
    [`https://m.youtube.com/watch?v=${YT}`],
    [`https://youtu.be/${YT}?si=abc`],
    [`https://www.youtube.com/shorts/${YT}`],
    [`https://www.youtube.com/live/${YT}`],
    [`https://www.youtube.com/embed/${YT}`],
    [`youtu.be/${YT}`],
    [`  ${YT}  `],
  ])('accepts %s', input => {
    expect(parseTourVideo(input)).toEqual({ provider: 'youtube', id: YT });
  });
});

describe('parseTourVideo: Vimeo', () => {
  it.each([
    ['https://vimeo.com/76979871', '76979871'],
    ['https://www.vimeo.com/76979871', '76979871'],
    ['https://player.vimeo.com/video/76979871', '76979871'],
    ['https://vimeo.com/channels/staffpicks/76979871', '76979871'],
    ['https://vimeo.com/groups/shortfilms/videos/76979871', '76979871'],
    ['https://vimeo.com/76979871/a1b2c3d4e5', '76979871:a1b2c3d4e5'],
    ['https://player.vimeo.com/video/76979871?h=a1b2c3d4e5&autoplay=1', '76979871:a1b2c3d4e5'],
  ])('accepts %s', (input, id) => {
    expect(parseTourVideo(input)).toEqual({ provider: 'vimeo', id });
  });

  it('drops a malformed unlisted hash instead of trusting it', () => {
    expect(parseTourVideo('https://player.vimeo.com/video/76979871?h=%22%3E%3Cscript')).toEqual({
      provider: 'vimeo',
      id: '76979871',
    });
  });
});

describe('parseTourVideo: Instagram', () => {
  it.each([
    ['https://www.instagram.com/reel/C8abc123XyZ/', 'reel:C8abc123XyZ'],
    ['https://www.instagram.com/reels/C8abc123XyZ/', 'reel:C8abc123XyZ'],
    ['https://www.instagram.com/p/C8abc123XyZ/?utm_source=ig_web_copy_link', 'p:C8abc123XyZ'],
    ['https://instagram.com/tv/C8abc123XyZ', 'tv:C8abc123XyZ'],
    ['https://www.instagram.com/hamlet.stays/reel/C8abc123XyZ/', 'reel:C8abc123XyZ'],
    ['instagram.com/p/C8abc123XyZ', 'p:C8abc123XyZ'],
  ])('accepts %s', (input, id) => {
    expect(parseTourVideo(input)).toEqual({ provider: 'instagram', id });
  });
});

describe('parseTourVideo: rejects', () => {
  it.each([
    [''],
    ['   '],
    ['https://www.instagram.com/hamlet.stays/'],
    ['https://www.instagram.com/stories/hamlet.stays/123/'],
    ['https://www.instagram.com/explore/tags/lagos/'],
    ['https://instagram.com.evil.example/p/C8abc123XyZ/'],
    ['https://evil.example/instagram.com/p/C8abc123XyZ/'],
    ['https://vimeo.com/channels/staffpicks'],
    ['https://vimeo.com/abc'],
    ['https://vimeo.com.evil.example/76979871'],
    ['https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'],
    ['https://www.youtube.com/playlist?list=PLx'],
    ['https://www.tiktok.com/@a/video/7123456789012345678'],
    ['javascript:alert(1)'],
    ['not a link'],
  ])('%s', input => {
    expect(parseTourVideo(input)).toBeNull();
  });

  it('rejects non-strings', () => {
    expect(parseTourVideo(undefined)).toBeNull();
    expect(parseTourVideo(42)).toBeNull();
  });
});

describe('validation and url builders', () => {
  it('validates provider/id pairs the same way the database does', () => {
    expect(isValidTourVideo('youtube', YT)).toBe(true);
    expect(isValidTourVideo('vimeo', '76979871:a1b2c3d4e5')).toBe(true);
    expect(isValidTourVideo('instagram', 'reel:C8abc123XyZ')).toBe(true);
    expect(isValidTourVideo('youtube', 'reel:C8abc123XyZ')).toBe(false);
    expect(isValidTourVideo('instagram', 'C8abc123XyZ')).toBe(false);
    expect(isValidTourVideo('tiktok', '1234567')).toBe(false);
    expect(toTourVideo('vimeo', 'nope')).toBeNull();
    expect(toTourVideo('vimeo', '76979871')).toEqual({ provider: 'vimeo', id: '76979871' });
  });

  it('rebuilds embed and watch urls from the id only', () => {
    expect(tourVideoEmbedUrl({ provider: 'youtube', id: YT })).toMatch(
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/,
    );
    expect(tourVideoEmbedUrl({ provider: 'vimeo', id: '76979871:a1b2c3d4e5' })).toBe(
      'https://player.vimeo.com/video/76979871?autoplay=1&dnt=1&h=a1b2c3d4e5',
    );
    expect(tourVideoEmbedUrl({ provider: 'instagram', id: 'reel:C8abc123XyZ' })).toBe(
      'https://www.instagram.com/reel/C8abc123XyZ/embed',
    );
    expect(tourVideoWatchUrl({ provider: 'instagram', id: 'p:C8abc123XyZ' })).toBe(
      'https://www.instagram.com/p/C8abc123XyZ/',
    );
    expect(tourVideoWatchUrl({ provider: 'vimeo', id: '76979871' })).toBe('https://vimeo.com/76979871');
    expect(tourVideoThumbnailUrl({ provider: 'youtube', id: YT })).toContain('ytimg.com');
    expect(tourVideoThumbnailUrl({ provider: 'vimeo', id: '76979871' })).toBeNull();
  });

  it('round-trips watch urls back through the parser', () => {
    for (const video of [
      { provider: 'youtube', id: YT },
      { provider: 'vimeo', id: '76979871:a1b2c3d4e5' },
      { provider: 'instagram', id: 'reel:C8abc123XyZ' },
    ] as const) {
      expect(parseTourVideo(tourVideoWatchUrl(video))).toEqual(video);
    }
  });
});

describe('HAMLET-hosted videos (cloudinary)', () => {
  const HOSTED = { provider: 'cloudinary', id: 'hamlet/tours/ab12CD34ef' } as const;

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts only ids inside the hamlet/tours folder, matching the database check', () => {
    expect(isValidTourVideo('cloudinary', 'hamlet/tours/ab12CD34ef')).toBe(true);
    expect(isValidTourVideo('cloudinary', 'hamlet/tours/' + 'a'.repeat(40))).toBe(true);
    for (const id of [
      'hamlet/tours/short',
      'hamlet/tours/' + 'a'.repeat(41),
      'other/tours/ab12CD34ef',
      'hamlet/tours/ab12CD34ef/extra',
      'hamlet/tours/../../secret1',
      'hamlet/tours/ab12 CD34ef',
      '/hamlet/tours/ab12CD34ef',
      'ab12CD34ef',
      '',
    ]) {
      expect(isValidTourVideo('cloudinary', id), id).toBe(false);
    }
    expect(toTourVideo('cloudinary', 'nope')).toBeNull();
    expect(toTourVideo('cloudinary', HOSTED.id)).toEqual(HOSTED);
  });

  it('reads the cloud name from the environment and ignores bad values', () => {
    expect(hostedVideoCloudName()).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', ' Hamlet-Media ');
    expect(hostedVideoCloudName()).toBe('hamlet-media');
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'bad/name?x=1');
    expect(hostedVideoCloudName()).toBeNull();
  });

  it('builds player and preview links from the id and cloud name only', () => {
    const player = hostedVideoDelivery(HOSTED, 'player', 'hamlet-media');
    expect(player?.sources).toEqual([
      {
        src: 'https://res.cloudinary.com/hamlet-media/video/upload/w_1280,c_limit,q_auto,vc_vp9/hamlet/tours/ab12CD34ef.webm',
        type: 'video/webm; codecs="vp9"',
      },
      {
        src: 'https://res.cloudinary.com/hamlet-media/video/upload/w_1280,c_limit,q_auto,vc_h264/hamlet/tours/ab12CD34ef.mp4',
        type: 'video/mp4',
      },
    ]);
    expect(player?.poster).toBe(
      'https://res.cloudinary.com/hamlet-media/video/upload/so_0,w_1280,c_limit,q_auto/hamlet/tours/ab12CD34ef.jpg',
    );

    const preview = hostedVideoDelivery(HOSTED, 'preview', 'hamlet-media');
    // Short, silent and small for listing cards.
    expect(preview?.sources[1].src).toContain('w_640,c_limit,q_auto:low,du_8,ac_none,vc_h264');
    expect(preview?.poster).toContain('so_0,w_640,c_limit,q_auto/');
  });

  it('returns nothing when hosting is not configured, the id is invalid or the provider differs', () => {
    expect(hostedVideoDelivery(HOSTED, 'player', null)).toBeNull();
    expect(hostedVideoDelivery({ provider: 'cloudinary', id: 'x' }, 'player', 'hamlet-media')).toBeNull();
    expect(hostedVideoDelivery({ provider: 'youtube', id: YT }, 'player', 'hamlet-media')).toBeNull();
  });

  it('has no iframe embed, and its watch and thumbnail links need the cloud name', () => {
    expect(tourVideoEmbedUrl(HOSTED)).toBeNull();
    expect(tourVideoWatchUrl(HOSTED)).toBeNull();
    expect(tourVideoThumbnailUrl(HOSTED)).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'hamlet-media');
    expect(tourVideoWatchUrl(HOSTED)).toMatch(/^https:\/\/res\.cloudinary\.com\/hamlet-media\/video\/upload\/.+\.mp4$/);
    expect(tourVideoThumbnailUrl(HOSTED)).toMatch(/\.jpg$/);
  });

  it('round-trips the watch link so an edit does not drop a hosted video', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'hamlet-media');
    expect(parseTourVideo(tourVideoWatchUrl(HOSTED))).toEqual(HOSTED);
  });

  it('accepts delivery links with any transform or extension but keeps only the id', () => {
    expect(
      parseTourVideo('https://res.cloudinary.com/some-other-cloud/video/upload/hamlet/tours/ab12CD34ef.webm'),
    ).toEqual(HOSTED);
    expect(
      parseTourVideo('https://res.cloudinary.com/hamlet-media/video/upload/w_640,du_8/v1712/hamlet/tours/ab12CD34ef'),
    ).toEqual(HOSTED);
  });

  it('rejects look-alike, non-https, image, wrong-folder and path-traversal links', () => {
    for (const input of [
      'http://res.cloudinary.com/hamlet-media/video/upload/hamlet/tours/ab12CD34ef.mp4',
      'https://res.cloudinary.com.evil.example/hamlet-media/video/upload/hamlet/tours/ab12CD34ef.mp4',
      'https://evil.example/res.cloudinary.com/hamlet-media/video/upload/hamlet/tours/ab12CD34ef.mp4',
      'https://res.cloudinary.com/hamlet-media/image/upload/hamlet/tours/ab12CD34ef.jpg',
      'https://res.cloudinary.com/hamlet-media/video/upload/other/folder/ab12CD34ef.mp4',
      'https://res.cloudinary.com/hamlet-media/video/upload/hamlet/tours/short.mp4',
      'https://res.cloudinary.com/hamlet-media/video/upload/hamlet/tours/../../ab12CD34ef.mp4',
      'https://res.cloudinary.com/hamlet-media/video/upload/hamlet/tours/ab12CD34ef.mp4/extra',
    ]) {
      expect(parseTourVideo(input), input).toBeNull();
    }
  });

  it('gives the listing form a value that always round-trips, even without a cloud name', () => {
    expect(parseTourVideo(tourVideoFormValue(HOSTED))).toEqual(HOSTED);
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'hamlet-media');
    expect(parseTourVideo(tourVideoFormValue(HOSTED))).toEqual(HOSTED);
    for (const video of [
      { provider: 'youtube', id: YT },
      { provider: 'vimeo', id: '76979871:a1b2c3d4e5' },
      { provider: 'instagram', id: 'reel:C8abc123XyZ' },
    ] as const) {
      expect(parseTourVideo(tourVideoFormValue(video))).toEqual(video);
    }
  });
});
