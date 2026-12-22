import { describe, expect, it } from 'vitest';
import { getMeasurementId, getMetaPixelId, isMeasurablePath } from './analyticsConsent';

describe('analytics consent helpers', () => {
  it('only accepts a well-formed GA4 measurement id', () => {
    expect(getMeasurementId('G-ABC123DEF4')).toBe('G-ABC123DEF4');
    expect(getMeasurementId('  G-ABC123DEF4 ')).toBe('G-ABC123DEF4');
    expect(getMeasurementId(undefined)).toBeNull();
    expect(getMeasurementId('')).toBeNull();
    expect(getMeasurementId('UA-12345-1')).toBeNull();
    expect(getMeasurementId('G-1')).toBeNull();
  });

  it('only accepts a well-formed Meta Pixel id', () => {
    expect(getMetaPixelId('123456789012345')).toBe('123456789012345');
    expect(getMetaPixelId(' 1234567890123456 ')).toBe('1234567890123456');
    expect(getMetaPixelId(undefined)).toBeNull();
    expect(getMetaPixelId('abc')).toBeNull();
    expect(getMetaPixelId('12345')).toBeNull();
  });

  it('never measures private areas', () => {
    for (const path of ['/admin', '/admin/users', '/account/bookings', '/partners/properties', '/auth/callback', '/signin']) {
      expect(isMeasurablePath(path)).toBe(false);
    }
    for (const path of ['/', '/blog/shortlet-vs-hotel-in-lagos', '/lagos/lekki', '/stays', '/accountability']) {
      expect(isMeasurablePath(path)).toBe(true);
    }
    expect(isMeasurablePath(null)).toBe(false);
  });
});
