import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { CurrencyProvider } from '@/lib/currency';
import { StayCardVideoPreview } from './StayCardVideoPreview';
import { StayListingCard } from './SiteShell';
import { StayVideo } from './StayVideo';

const HOSTED = { provider: 'cloudinary', id: 'hamlet/tours/AbCd1234EfGh5678' } as const;
const CLOUD = 'hamlet-media';

function stay(overrides: Partial<PublicStayRecord> = {}): PublicStayRecord {
  return {
    id: 'c025a253-3e3d-4ea1-80e2-dd354c545b3b',
    slug: 'lekki-2-bed-c025a253',
    title: 'Lekki 2-bed',
    property_type: 'Apartment',
    area: 'Lekki Phase 1',
    public_address: 'Admiralty Way',
    guest_nightly_ngn: 120000,
    cleaning_fee: 0,
    mandatory_charges: [],
    refundable_deposit: 0,
    bedrooms: 2,
    bathrooms: 2,
    capacity: 4,
    bed_setup: null,
    amenities: [],
    image_urls: ['https://images.example.com/a.jpg', 'https://images.example.com/b.jpg'],
    house_rules: [],
    status: 'approved',
    verification: null,
    trust_label: null,
    first_available_date: null,
    availability_confirmation_status: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function renderCard(record: PublicStayRecord) {
  return renderToStaticMarkup(
    <CurrencyProvider>
      <StayListingCard stay={record} />
    </CurrencyProvider>,
  );
}

const withHosted = { tour_video_provider: 'cloudinary', tour_video_id: HOSTED.id };

afterEach(() => vi.unstubAllEnvs());

describe('StayVideo (stay page)', () => {
  it('plays a HAMLET-hosted video in the browser player, loading only a poster until play', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', CLOUD);
    const html = renderToStaticMarkup(<StayVideo video={HOSTED} title="Lekki 2-bed" />);
    expect(html).toContain('data-provider="cloudinary"');
    expect(html).toContain('<video');
    expect(html).toContain('controls');
    expect(html).toContain('preload="none"');
    expect(html).toContain('poster="https://res.cloudinary.com/hamlet-media/video/upload/so_0,w_1280,c_limit,q_auto/hamlet/tours/AbCd1234EfGh5678.jpg"');
    expect(html).toContain('type="video/mp4"');
    expect(html).toContain('type="video/webm; codecs=&quot;vp9&quot;"');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('Watch on');
    expect(html).not.toContain('autoPlay');
  });

  it('shows nothing for a hosted video while hosting is not configured', () => {
    expect(renderToStaticMarkup(<StayVideo video={HOSTED} title="x" />)).toBe('');
  });

  it('still shows YouTube as a tap-to-play poster with a Watch on link and no iframe yet', () => {
    const html = renderToStaticMarkup(<StayVideo video={{ provider: 'youtube', id: 'dQw4w9WgXcQ' }} title="x" />);
    expect(html).toContain('Play YouTube video tour');
    expect(html).toContain('Watch on YouTube');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('<video');
  });
});

describe('StayCardVideoPreview (card)', () => {
  it('renders no video on the server, so the first paint is just the photo', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', CLOUD);
    const html = renderToStaticMarkup(<StayCardVideoPreview video={HOSTED} active hasPhoto />);
    expect(html).toContain('data-testid="stay-card-video-preview"');
    expect(html).toContain('pointer-events-none');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('<video');
    expect(html).not.toContain('<img');
  });

  it('uses the first frame as the card image when the listing has no photos', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', CLOUD);
    const html = renderToStaticMarkup(<StayCardVideoPreview video={HOSTED} active hasPhoto={false} />);
    expect(html).toContain('<img');
    expect(html).toContain('so_0,w_640,c_limit,q_auto/hamlet/tours/AbCd1234EfGh5678.jpg');
    expect(html).not.toContain('<video');
  });

  it('renders nothing when hosting is not configured', () => {
    expect(renderToStaticMarkup(<StayCardVideoPreview video={HOSTED} active hasPhoto />)).toBe('');
  });
});

describe('StayListingCard video behaviour', () => {
  it('adds the badge and preview layer to a card with a hosted video', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', CLOUD);
    const html = renderCard(stay(withHosted));
    expect(html).toContain('hl-video-badge');
    expect(html).toContain('Video tour');
    expect(html).toContain('stay-card-video-preview');
    // The photo is still the card's image.
    expect(html).toContain('https://images.example.com/a.jpg');
  });

  it('gives a YouTube video the badge but no preview', () => {
    const html = renderCard(stay({ tour_video_provider: 'youtube', tour_video_id: 'dQw4w9WgXcQ' }));
    expect(html).toContain('hl-video-badge');
    expect(html).not.toContain('stay-card-video-preview');
  });

  it('leaves a card without a video exactly as before', () => {
    const html = renderCard(stay());
    expect(html).not.toContain('hl-video-badge');
    expect(html).not.toContain('stay-card-video-preview');
  });

  it('does not promise a hosted video when hosting is not configured', () => {
    const html = renderCard(stay({ ...withHosted, image_urls: [] }));
    expect(html).not.toContain('hl-video-badge');
    expect(html).not.toContain('stay-card-video-preview');
    expect(html).toContain('Photo coming soon');
  });

  it('shows a video-only card (no photos) with the first frame instead of an empty box', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', CLOUD);
    const html = renderCard(stay({ ...withHosted, image_urls: [] }));
    expect(html).toContain('stay-card-video-preview');
    expect(html).not.toContain('Photo coming soon');
  });
});
