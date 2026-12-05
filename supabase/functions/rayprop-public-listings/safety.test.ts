import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), `supabase/functions/${path}`), 'utf8');
const publicProxy = read('rayprop-public-listings/index.ts');
const projection = read('rayprop-public-listings/projection.ts');
const availabilityProxy = read('rayprop-availability/index.ts');
const syncFunction = read('rayprop-sync/index.ts');

describe('RayProp public lookup safety', () => {
  it('serves browsing from HAMLET\'s own copy and never scans the provider page by page', () => {
    expect(publicProxy).toContain("db.from('provider_listings')");
    expect(publicProxy).toContain("db.rpc('provider_listing_states'");
    // The old state scan read up to 30 provider pages per refresh and triggered provider blocks.
    expect(publicProxy).not.toContain('maxPages');
    expect(publicProxy).not.toContain('loadCatalogueStates');
    // The only live state call is a single one-listing request.
    expect(publicProxy).toContain("url.searchParams.set('limit', '1')");
  });

  it('uses the live provider only while the copy has never been filled', () => {
    const handler = publicProxy.slice(publicProxy.indexOf('const result = await coalesce('));
    expect(handler.indexOf('copyHasListings(db)')).toBeLessThan(handler.indexOf('searchLive(providerKey, search)'));
  });

  it('keeps provider details out of the copy: an explicit public allow-list', () => {
    for (const field of [
      'id:', 'unique_listing_id:', 'title:', 'city:', 'state:', 'neighborhood:',
      'property_category:', 'bedrooms:', 'bathrooms:', 'max_guests:',
      'price_per_night:', 'currency:', 'minimum_stay:', 'check_in_time:',
      'check_out_time:', 'amenities:', 'house_rules:', 'listing_images:',
    ]) {
      expect(projection).toContain(field);
    }
    expect(projection).toContain('is_primary:');
    expect(projection).not.toMatch(/host_name|host_phone|host_email|exact_address|latitude|longitude|street_address/i);
    // Whatever the provider sends, only the allow-list is stored or returned.
    expect(publicProxy).toContain('projectListing(listing)');
    expect(syncFunction + read('rayprop-sync/logic.ts')).toContain('projectListing(');
  });

  it('strips hidden characters from every provider text field', () => {
    expect(projection).toContain('stripInvisible');
    for (const field of ['id', 'unique_listing_id', 'title', 'city', 'state', 'neighborhood', 'property_category', 'currency', 'check_in_time', 'check_out_time']) {
      expect(projection).toContain(`${field}: text(listing.${field})`);
    }
    expect(projection).toContain('.map(stripInvisible)');
    expect(projection).toContain('image_url: stripInvisible(image.image_url)');
  });

  it('validates real calendar dates and rejects past Lagos check-ins before any provider call', () => {
    expect(availabilityProxy).toContain("!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)");
    expect(availabilityProxy).toContain("timeZone: 'Africa/Lagos'");
    expect(availabilityProxy).toContain('if (checkIn < todayInLagos)');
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
    // Answers kept in memory are free: the limit is checked after the memory lookup and before any work.
    const post = publicProxy.slice(publicProxy.indexOf('const cacheKey = JSON.stringify(search)'));
    expect(post.indexOf('pageCache.get(cacheKey)')).toBeLessThan(post.indexOf('searchLimit(clientKey(req))'));
    expect(post.indexOf('searchLimit(clientKey(req))')).toBeLessThan(post.indexOf('await coalesce('));
    const availabilityTail = availabilityProxy.slice(availabilityProxy.indexOf('const cacheKey ='));
    expect(availabilityTail.indexOf('answerCache.get(cacheKey)')).toBeLessThan(availabilityTail.indexOf('checkLimit(clientKey(req))'));
    expect(availabilityTail.indexOf('checkLimit(clientKey(req))')).toBeLessThan(availabilityTail.indexOf('await check()'));
  });
});

describe('RayProp sync safety', () => {
  it('only runs for the scheduled job, never for visitors', () => {
    expect(syncFunction).toContain("x-hamlet-internal-secret");
    expect(syncFunction).toContain("'verify_hamlet_email_dispatch_secret'");
    expect(syncFunction.indexOf('unauthorized')).toBeLessThan(syncFunction.indexOf("from('provider_sync_runs')"));
  });

  it('is gentle: one page at a time, pauses between pages, stops at the first refusal', () => {
    expect(syncFunction).toContain('await sleep(SYNC_PAGE_DELAY_MS)');
    expect(syncFunction).toContain('if (!upstream.ok)');
    expect(syncFunction).toContain('break;');
    expect(syncFunction).not.toContain('Promise.all');
  });

  it('only deletes listings after a fully finished, error-free scan', () => {
    expect(syncFunction).toContain('if (complete && !failure && seen > 0)');
    expect(syncFunction.indexOf('.delete()')).toBeGreaterThan(syncFunction.indexOf('if (complete && !failure && seen > 0)'));
    expect(syncFunction.match(/\.delete\(\)/g)).toHaveLength(1);
  });
});
