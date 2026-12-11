import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TourVideoUploader } from './TourVideoUploader';

const VIDEO = { provider: 'cloudinary', id: 'hamlet/tours/AbCd1234EfGh5678' } as const;
const noop = () => {};

function render(props: Partial<Parameters<typeof TourVideoUploader>[0]> = {}) {
  return renderToStaticMarkup(
    <TourVideoUploader
      db={null}
      propertyId="c025a253-3e3d-4ea1-80e2-dd354c545b3b"
      title="Lekki 2-bed"
      video={null}
      allowUpload
      onUploaded={noop}
      onRemove={noop}
      {...props}
    />,
  );
}

describe('TourVideoUploader', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('offers a video picker with the rules in plain words when there is no video yet', () => {
    const html = render();
    expect(html).toContain('Upload a walkthrough video of the property');
    expect(html).toContain('MP4, MOV, M4V or WEBM, up to 60 seconds and 100 MB.');
    expect(html).toContain('Select a video');
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="video\/mp4,video\/quicktime,video\/webm,\.mp4,\.mov,\.m4v,\.webm"/);
    expect(html).not.toContain('<video');
  });

  it('shows nothing to pick when uploads are not allowed and there is no video', () => {
    const html = render({ allowUpload: false });
    expect(html).not.toContain('type="file"');
    expect(html).not.toContain('Select a video');
  });

  it('shows the current video with Replace and Remove, and a note that removal needs a save', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'hamlet-media');
    const html = render({ video: VIDEO });
    expect(html).toContain('<video');
    expect(html).toContain('preload="none"');
    expect(html).toContain('https://res.cloudinary.com/hamlet-media/video/upload/');
    expect(html).toContain('aria-label="Video tour: Lekki 2-bed"');
    expect(html).toContain('Replace video');
    expect(html).toContain('Remove video');
    expect(html).toContain('takes effect when you save your changes');
  });

  it('keeps Remove but hides Replace when the listing can no longer take uploads', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'hamlet-media');
    const html = render({ video: VIDEO, allowUpload: false });
    expect(html).toContain('Remove video');
    expect(html).not.toContain('Replace video');
    expect(html).not.toContain('type="file"');
  });

  it('does not break when a video exists but hosting is not configured', () => {
    const html = render({ video: VIDEO });
    expect(html).not.toContain('<video');
    expect(html).toContain('Remove video');
  });
});
