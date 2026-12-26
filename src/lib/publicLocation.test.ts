import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toPublicStayRecord } from './next-supabase';
import {
  hasStreetLevelText,
  publicAreaLabel,
  publicListingTitle,
  toAreaLevelProviderListing,
  toAreaLevelStay,
} from './publicLocation';
import { wellFormedProviderStays } from './rayprop-public';
import { buildPropertyDetailSchema } from './structured-data';

// Every street and estate below is invented or a well-known main road, never a real listing's address.
describe('area-level location before booking', () => {
  it('shows recognised neighbourhoods and replaces anything else with the wider area', () => {
    expect(publicAreaLabel('Lekki Phase 1', 'Lekki')).toBe('Lekki Phase 1');
    expect(publicAreaLabel('Ajao Estate', 'Isolo')).toBe('Ajao Estate');
    expect(publicAreaLabel('Example Street', 'Yaba')).toBe('Yaba');
    expect(publicAreaLabel('12 Example Close, Akoka', 'Yaba')).toBe('Akoka');
    expect(publicAreaLabel('Example Gardens', 'Ikoyi')).toBe('Ikoyi');
    expect(publicAreaLabel('Lekki Palm City', 'Ajah')).toBe('Ajah');
    // A road named after another area is not that area.
    expect(publicAreaLabel('Ikorodu Road', 'Maryland')).toBe('Maryland');
    expect(publicAreaLabel('Unknown place', 'Abuja')).toBe('Abuja');
    expect(publicAreaLabel('Example Street', '5 Example Road')).toBe('');
  });

  it('keeps area-level titles and rewrites street-level ones with size and type intact', () => {
    for (const title of [
      '2 Bedroom Shortlet in Lekki Phase 1',
      '3 Bedroom in Mende Maryland Lagos',
      '1 Bedroom Shortlet in Oniru, vi',
      'Spacious Shortlet Apartment @Akoka',
      'Luxury 2Bedroom Apartment for Short and Long Stay.',
      'Studio in Yaba with inverter',
      'Apartment in a gated estate',
      'Quiet flat close to everything',
    ]) {
      const kept = publicListingTitle(title, { area: 'Yaba', bedrooms: 2 });
      if (title === 'Apartment in a gated estate') expect(kept).toBe('Apartment in Yaba');
      else expect(kept).toBe(title);
    }
    expect(publicListingTitle('2 Bedroom in Example Street, ikate', { area: 'Ikate' })).toBe('2 Bedroom in Ikate');
    expect(publicListingTitle('Studio at 5 Example Rd (no kitchen)', { area: 'Yaba' })).toBe('Studio in Yaba (no kitchen)');
    expect(publicListingTitle('Flat in Yaba near Example Plaza', { area: 'Yaba' })).toBe('Flat in Yaba');
    expect(publicListingTitle('Example Court Residence', { area: 'Ikoyi', bedrooms: 3 })).toBe('3 Bedroom Shortlet in Ikoyi');
    expect(publicListingTitle('Example Estate Studio', { area: 'Ajah' })).toBe('Studio Shortlet in Ajah');
  });

  it('does not mistake ordinary wording for a street', () => {
    for (const text of ['24/7 Estate Power', 'No parking on the street', 'Close to shops', 'Gated estate', 'Turn off the lights', 'Short and Long Stay']) {
      expect(hasStreetLevelText(text), text).toBe(false);
    }
    for (const text of ['Example Avenue', '14 Example St.', 'Block 4', 'Example Estate']) {
      expect(hasStreetLevelText(text), text).toBe(true);
    }
  });

  it('cleans a partner listing everywhere it enters the site, and is stable when applied twice', () => {
    const raw = {
      id: 'x', title: '2 Bedroom in Example Street', neighborhood: 'Example Street', city: 'Yaba', state: 'Lagos',
      house_rules: ['Enter through Example Close, quietly', 'No smoking'], amenities: ['Wi-Fi', 'Pool on Example Road'], listing_images: [],
    };
    const [stay] = wellFormedProviderStays([raw]);
    expect(JSON.stringify(stay)).not.toMatch(/example/i);
    expect(stay).toMatchObject({ neighborhood: 'Yaba', city: 'Yaba', title: '2 Bedroom in Yaba', house_rules: ['Enter through the area, quietly', 'No smoking'], amenities: ['Wi-Fi'] });
    expect(toAreaLevelProviderListing(stay!)).toEqual(stay);
  });

  it('cleans a HAMLET listing, its link and its structured data, but keeps areas used by filters', () => {
    const stay = toPublicStayRecord({
      id: 'p1', slug: '2-bedroom-example-street-ikate-ab12', title: '2 Bedroom on Example Street', area: 'Lekki Phase 1',
      public_address: '14 Example Street, Ikate, Lekki', bedrooms: 2, status: 'approved', guest_nightly_ngn: 100000,
    });
    expect(stay.public_address).toBe('Ikate, Lekki');
    expect(stay.slug).toBe('');
    expect(stay.title).toBe('2 Bedroom Shortlet in Lekki Phase 1');
    expect(JSON.stringify(buildPropertyDetailSchema({ stay }))).not.toMatch(/example street|streetAddress/i);
    // Rows that select fewer columns do not gain any.
    expect(Object.keys(toAreaLevelStay({ id: 'p1', slug: 'two-bed-yaba' }))).toEqual(['id', 'slug']);
  });

  it('every page and route that reads listings goes through the rule', () => {
    const read = (path: string) => readFileSync(path, 'utf8');
    for (const path of [
      'app/api/og/property/[id]/route.ts', 'app/api/share/qr/route.ts', 'app/api/partner/share/card/route.ts',
      'app/partners/marketing/page.tsx', 'app/sitemap.ts', 'app/stays/[id]/page.tsx', 'app/api/public/rayprop-listings/route.ts',
    ]) expect(read(path), path).toMatch(/toAreaLevel(?:Stay|ProviderListing)\(|map\(toAreaLevel/);
    for (const path of ['app/page.tsx', 'app/stays/page.tsx', 'app/lagos/[area]/page.tsx', 'src/lib/llm-discovery.ts']) {
      expect(read(path), path).toMatch(/toPublicStayRecord\(/);
    }
    expect(read('app/stays/[id]/page.tsx')).not.toMatch(/public_location_summary|public_landmarks|stay\.public_address/);
  });
});
