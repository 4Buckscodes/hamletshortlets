import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShareStudio, type ShareStudioStay } from './ShareStudio';
import type { MarketingCardLayoutInput } from '@/lib/share-card-layout';

const stay: ShareStudioStay = {
  id: 'p1',
  title: 'Ikoyi Waterfront Two-Bedroom',
  area: 'Ikoyi',
  guest_nightly_ngn: 190000,
  image_urls: ['/images/prop/living-1.jpg', '/images/prop/penthouse.jpg'],
  deal_terms: { authorised: true, estimated_per_night_ngn: 25000, basis_label: 'completed stays' } as never,
};

function layoutFor(cardType: 'guest' | 'partner'): MarketingCardLayoutInput {
  return {
    stay: { ...stay, property_type: 'Serviced apartment', bedrooms: 2, bathrooms: 2, capacity: 4, amenities: ['Wi-Fi'], status: 'approved', verification: null },
    cardType,
    format: 'portrait',
    theme: 'midnight',
    partnerDisplayName: 'Amaka Homes',
  };
}

const noop = () => undefined;
function studio(cardType: 'guest' | 'partner', over: Partial<{ message: string; busy: 'send' | 'download' | null; copied: boolean }> = {}) {
  return renderToStaticMarkup(
    <ShareStudio
      selected={stay}
      cardType={cardType}
      onCardType={noop}
      format="portrait"
      onFormat={noop}
      theme="midnight"
      onTheme={noop}
      imageIndex={0}
      onImageIndex={noop}
      showAmenities
      onShowAmenities={noop}
      showCapacity
      onShowCapacity={noop}
      includeQr
      onIncludeQr={noop}
      identity="company"
      onIdentity={noop}
      names={{ company: 'Amaka Homes', fullName: 'Amaka Obi' }}
      layout={layoutFor(cardType)}
      photoUrl="/images/prop/living-1.jpg"
      qrTargetUrl="https://hamlet.rest/stays/p1?ref=abc"
      busy={over.busy ?? null}
      message={over.message ?? ''}
      copied={over.copied ?? false}
      onSend={noop}
      onDownload={noop}
      onCopy={noop}
      onLinkOnly={noop}
    />,
  );
}

describe('Share Studio', () => {
  it('offers flyer actions and keeps the selected property outside the studio controls', () => {
    const html = studio('guest');
    for (const text of ['Send flyer on WhatsApp', 'Download PNG', 'Copy link', 'Open WhatsApp with just the link', '1. Who is it for', '2. Shape and look', '3. Details on the flyer']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('Which stay');
    for (const text of ['Social preview', 'Portrait post', 'Story / Status', 'Midnight Editorial']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('by Amaka Homes');
  });

  it('says what a partner flyer earns only when it is authorised, and never on a guest flyer', () => {
    expect(studio('partner')).toContain('Shows your authorised earning of about');
    expect(studio('partner')).toContain('25,000');
    expect(studio('guest')).not.toContain('25,000');
    expect(studio('guest')).not.toContain('Shows your authorised earning');
    expect(studio('guest')).not.toContain('Partner Network (anonymous)');
    expect(studio('partner')).toContain('Partner Network (anonymous)');
  });

  it('shows progress and errors accessibly', () => {
    expect(studio('guest', { busy: 'send' })).toContain('Getting your flyer ready');
    expect(studio('guest', { message: 'Could not send the flyer.' })).toContain('role="alert"');
    expect(studio('guest', { copied: true })).toContain('Link copied');
  });
});

describe('Share Studio wiring', () => {
  const page = readFileSync(resolve(process.cwd(), 'app/partners/marketing/page.tsx'), 'utf8');
  const route = readFileSync(resolve(process.cwd(), 'app/api/partner/share/card/route.ts'), 'utf8');

  it('shares the flyer image itself where the phone allows, and falls back to saving it plus the link', () => {
    expect(page).toContain('navigator.canShare');
    // One message: the image and its caption go to the share sheet together.
    expect(page).toContain('navigator.share({ files: [file], text: caption })');
    expect(page).toContain("caught.name === 'AbortError'");
  });

  it('passes the provider source through to both preview and server-rendered flyers', () => {
    expect(page).toContain("listingSource: selectedStay.id.startsWith('rayprop:') ? 'rayprop' as const : 'hamlet' as const");
    expect(route).toContain("listingSource: 'rayprop'");
  });

  it('keeps the finished flyer ready so Send does not wait, and the route can still warm without recording', () => {
    expect(page).toContain('readyFlyerRef');
    expect(route).toContain("searchParams.get('warm') === '1' && !download");
    expect(route).toContain('status: 204');
  });
});
