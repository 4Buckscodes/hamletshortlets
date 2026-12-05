import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const publicProxy = readFileSync(
  resolve(process.cwd(), 'supabase/functions/rayprop-public-listings/index.ts'),
  'utf8',
);
const availabilityProxy = readFileSync(
  resolve(process.cwd(), 'supabase/functions/rayprop-availability/index.ts'),
  'utf8',
);

describe('RayProp public proxy safety', () => {
  it('loads every API catalogue page to derive state coverage and caches the state response', () => {
    expect(publicProxy).toContain("url.searchParams.set('page', String(page))");
    expect(publicProxy).toContain("url.searchParams.set('limit', String(pageSize))");
    expect(publicProxy).toContain('payload?.meta?.hasMore');
    expect(publicProxy).toContain("url.searchParams.get('resource') !== 'states'");
    expect(publicProxy).toContain('listing.state');
    expect(publicProxy).toContain('s-maxage=3600');
    expect(publicProxy).toContain('stale-while-revalidate=86400');
    expect(publicProxy).toContain('statesCache');
  });

  it('projects an explicit public listing allowlist', () => {
    expect(publicProxy).toContain('const publicListings = listings.slice(0, limit).map');
    for (const field of [
      'id:', 'unique_listing_id:', 'title:', 'city:', 'state:', 'neighborhood:',
      'property_category:', 'bedrooms:', 'bathrooms:', 'max_guests:',
      'price_per_night:', 'currency:', 'minimum_stay:', 'check_in_time:',
      'check_out_time:', 'amenities:', 'listing_images:',
    ]) {
      expect(publicProxy).toContain(field);
    }
    expect(publicProxy).toContain('image_url: stripInvisible(image.image_url)');
    expect(publicProxy).toContain('is_primary:');
    expect(publicProxy).not.toMatch(/return\s+json\(\{\s*ok:\s*true,\s*data:\s*listings/);
  });

  it('does not expose provider address or host identity in public listing summaries', () => {
    const projection = publicProxy.split('const publicListings =')[1]?.split('return json({')[0] ?? '';
    expect(projection).not.toMatch(/host_name|host_phone|host_email|exact_address|latitude|longitude|street_address/i);
  });

  it('validates real calendar dates and rejects past Lagos check-ins before upstream fetch', () => {
    expect(availabilityProxy).toContain("!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)");
    expect(availabilityProxy).toContain("timeZone: 'Africa/Lagos'");
    expect(availabilityProxy).toContain("if (checkIn < todayInLagos)");
    expect(availabilityProxy.indexOf('if (checkIn < todayInLagos)')).toBeLessThan(
      availabilityProxy.indexOf('const upstream = await fetch(url'),
    );
  });

  it('returns only availability primitives, not the raw provider payload', () => {
    expect(availabilityProxy).toContain('available, status, check_in: checkIn, check_out: checkOut');
    expect(availabilityProxy).not.toContain('data: payload');
  });

  it('limits and caches public lookups so visitors cannot drain the provider allowance', () => {
    for (const source of [publicProxy, availabilityProxy]) {
      expect(source).toContain("from './guard.ts'");
      expect(source).toContain('createRateLimiter(');
      expect(source).toContain('status: 429');
      expect(source).toContain("'Retry-After'");
      expect(source).toContain('coalesce(');
    }
    // Answers kept in memory are free: the limit is checked only after the memory lookup, and always
    // before any provider call. (HAMLET's own servers make these calls for every visitor, so counting
    // memory hits would let one busy minute block everyone.)
    const listingsPostTail = publicProxy.slice(publicProxy.indexOf('const cacheKey = url.toString()'));
    expect(listingsPostTail.indexOf('pageCache.get(cacheKey)')).toBeLessThan(listingsPostTail.indexOf('searchLimit(clientKey(req))'));
    expect(listingsPostTail.indexOf('searchLimit(clientKey(req))')).toBeLessThan(listingsPostTail.indexOf('await fetchPage()'));
    expect(publicProxy.indexOf('statesCache.get(\'states\')')).toBeLessThan(publicProxy.indexOf('searchLimit(clientKey(req))'));
    const availabilityTail = availabilityProxy.slice(availabilityProxy.indexOf('const cacheKey ='));
    expect(availabilityTail.indexOf('answerCache.get(cacheKey)')).toBeLessThan(availabilityTail.indexOf('checkLimit(clientKey(req))'));
    expect(availabilityTail.indexOf('checkLimit(clientKey(req))')).toBeLessThan(availabilityTail.indexOf('await check()'));
  });

  it('strips hidden characters from every provider text field before it is returned', () => {
    expect(publicProxy).toContain("stripInvisible(listing.title)");
    for (const field of ['city', 'state', 'neighborhood', 'property_category', 'unique_listing_id']) {
      expect(publicProxy).toContain(`stripInvisible(listing.${field})`);
    }
    expect(publicProxy).toContain('.map(stripInvisible)');
    expect(publicProxy).toContain('stripInvisible(image.image_url)');
  });
});
