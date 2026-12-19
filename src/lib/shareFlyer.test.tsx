import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildMarketingCardElement, type MarketingCardLayoutInput } from './share-card-layout';
import { resolvePartnerDisplayName } from './share-engine';

const stay = {
  id: 'p1',
  title: 'Ikoyi Waterfront Two-Bedroom',
  area: 'Ikoyi',
  property_type: 'Serviced apartment',
  bedrooms: 2,
  bathrooms: 2,
  capacity: 4,
  guest_nightly_ngn: 190000,
  amenities: ['24/7 Power', 'Wi-Fi'],
  image_urls: ['/images/prop/living-1.jpg'],
  status: 'approved',
  verification: { ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' },
};

const base: MarketingCardLayoutInput = { stay, cardType: 'guest', format: 'portrait', theme: 'midnight' };
const html = (input: MarketingCardLayoutInput) =>
  renderToStaticMarkup(buildMarketingCardElement(input, '/images/prop/living-1.jpg', null));

describe('flyer sharer name (printed as "by <name>")', () => {
  it('picks the name by the partner choice and falls back sensibly', () => {
    const names = { company: 'Amaka Homes', fullName: 'Amaka Obi' };
    expect(resolvePartnerDisplayName({ cardType: 'guest', identity: 'company', ...names })).toBe('Amaka Homes');
    expect(resolvePartnerDisplayName({ cardType: 'guest', identity: 'name', ...names })).toBe('Amaka Obi');
    expect(resolvePartnerDisplayName({ cardType: 'guest', identity: 'company', company: '', fullName: 'Amaka Obi' })).toBe('Amaka Obi');
    expect(resolvePartnerDisplayName({ cardType: 'guest', identity: 'none', ...names })).toBeNull();
    // The anonymous label belongs on partner briefs only.
    expect(resolvePartnerDisplayName({ cardType: 'guest', identity: 'network', ...names })).toBeNull();
    expect(resolvePartnerDisplayName({ cardType: 'partner', identity: 'network', ...names })).toBe('HAMLET Partner Network');
  });

  it('prints "by <name>" on every flyer format, and nothing when no name is set', () => {
    for (const format of ['social', 'portrait', 'story'] as const) {
      for (const cardType of ['guest', 'partner'] as const) {
        expect(html({ ...base, cardType, format, partnerDisplayName: 'Amaka Homes' })).toContain('by Amaka Homes');
        expect(html({ ...base, cardType, format, partnerDisplayName: null })).not.toContain('by Amaka');
      }
    }
  });

  it('never shows partner earnings on a guest flyer, even when deal terms are passed', () => {
    const terms = { authorised: true, estimated_per_night_ngn: 25000 } as never;
    for (const format of ['social', 'portrait', 'story'] as const) {
      const guest = html({ ...base, format, dealTerms: terms, partnerDisplayName: 'Amaka Homes' });
      expect(guest).not.toMatch(/25,000|earn/i);
    }
  });

  it('keeps HAMLET branding without falsely displaying verification badges', () => {
    const rayPropFlyer = html({
      ...base,
      stay: {
        ...stay,
        status: 'provider',
        listingSource: 'rayprop',
        verification: null,
        guest_nightly_ngn: null,
      },
    });

    expect(rayPropFlyer).toContain('HAMLET');
    expect(rayPropFlyer).not.toContain('PARTNER-SUPPLIED STAY');
    expect(rayPropFlyer).not.toContain('Verified by HAMLET');
    expect(rayPropFlyer).not.toContain('Approved listing');
    expect(rayPropFlyer).not.toContain('Verified Listing');
    expect(rayPropFlyer).not.toContain('VERIFIED LAGOS STAY');
  });

  it('shows the HAMLET verification badge only when all four recorded checks are complete', () => {
    const partiallyChecked = html({
      ...base,
      stay: {
        ...stay,
        verification: {
          ownership: 'verified',
          identity: 'verified',
          authority: 'verified',
          inspection: 'pending_review',
        },
      },
    });

    expect(partiallyChecked).toContain('Approved listing');
    expect(partiallyChecked).not.toContain('Verified by HAMLET');
    expect(html(base)).toContain('Verified by HAMLET');
  });
});

describe('flyer layout is shared by the server render and the browser preview', () => {
  it('stays free of Node-only imports', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/lib/share-card-layout.tsx'), 'utf8');
    expect(src).not.toMatch(/from 'node:|from "node:|require\(/);
    const preview = readFileSync(resolve(process.cwd(), 'src/components/share/LiveFlyerPreview.tsx'), 'utf8');
    expect(preview).toContain("from '@/lib/share-card-layout'");
    expect(preview).not.toMatch(/from 'node:/);
  });

  it('is what the server renders to PNG', () => {
    const artwork = readFileSync(resolve(process.cwd(), 'src/lib/share-artwork.tsx'), 'utf8');
    expect(artwork).toContain('buildMarketingCardElement(input, photoDataUrl, qrDataUrl)');
  });
});
