import { describe, expect, it } from 'vitest';
import { previewPlaybackAllowed, stayTourVideo } from './tourVideoPreview';

describe('previewPlaybackAllowed', () => {
  const normal = { reducedMotion: false, saveData: false, effectiveType: '4g' };

  it('plays on a normal connection, and when the connection type is unknown', () => {
    expect(previewPlaybackAllowed(normal)).toBe(true);
    expect(previewPlaybackAllowed({ ...normal, effectiveType: null })).toBe(true);
    expect(previewPlaybackAllowed({ reducedMotion: false, saveData: false })).toBe(true);
    expect(previewPlaybackAllowed({ ...normal, effectiveType: '3g' })).toBe(true);
  });

  it('stays off for reduced motion, data saver, and 2G', () => {
    expect(previewPlaybackAllowed({ ...normal, reducedMotion: true })).toBe(false);
    expect(previewPlaybackAllowed({ ...normal, saveData: true })).toBe(false);
    expect(previewPlaybackAllowed({ ...normal, effectiveType: '2g' })).toBe(false);
    expect(previewPlaybackAllowed({ ...normal, effectiveType: 'slow-2g' })).toBe(false);
  });
});

describe('stayTourVideo', () => {
  const hosted = { tour_video_provider: 'cloudinary', tour_video_id: 'hamlet/tours/AbCd1234EfGh5678' };

  it('returns a valid video for any provider', () => {
    expect(stayTourVideo({ tour_video_provider: 'youtube', tour_video_id: 'dQw4w9WgXcQ' })).toEqual({
      provider: 'youtube',
      id: 'dQw4w9WgXcQ',
    });
    expect(stayTourVideo(hosted, 'hamlet-media')).toEqual({ provider: 'cloudinary', id: hosted.tour_video_id });
  });

  it('returns nothing for missing or invalid values', () => {
    expect(stayTourVideo({})).toBeNull();
    expect(stayTourVideo({ tour_video_provider: null, tour_video_id: null })).toBeNull();
    expect(stayTourVideo({ tour_video_provider: 'cloudinary', tour_video_id: '../../x' }, 'hamlet-media')).toBeNull();
    expect(stayTourVideo({ tour_video_provider: 'tiktok', tour_video_id: '123456789' })).toBeNull();
  });

  it('hides a hosted video while hosting is not configured, but not other providers', () => {
    expect(stayTourVideo(hosted, null)).toBeNull();
    expect(stayTourVideo({ tour_video_provider: 'youtube', tour_video_id: 'dQw4w9WgXcQ' }, null)).not.toBeNull();
  });
});
