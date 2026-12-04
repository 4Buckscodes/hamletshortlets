import { describe, expect, it } from 'vitest';
import { isValidSender, resolveAdminSender } from './sender';

describe('admin email sender', () => {
  it('prefers the outreach sender when it is valid', () => {
    expect(resolveAdminSender('HAMLET Team <hello@hamlet.rest>', 'HAMLET <notifications@send.hamlet.rest>')).toEqual({
      from: 'HAMLET Team <hello@hamlet.rest>',
      usedOutreach: true,
    });
  });

  it('falls back to the normal sender when outreach is unset or invalid', () => {
    const fallback = 'HAMLET <notifications@send.hamlet.rest>';
    for (const bad of [undefined, '', '   ', 'not an email', 'HAMLET <broken>', 'a@b.c\nbcc: x@y.z', 'replace_with_sender@x.com']) {
      expect(resolveAdminSender(bad, fallback)).toEqual({ from: fallback, usedOutreach: false });
    }
  });

  it('returns null when neither sender is usable', () => {
    expect(resolveAdminSender('', '')).toBeNull();
  });

  it('accepts plain and named addresses and rejects header injection', () => {
    expect(isValidSender('hello@hamlet.rest')).toBe(true);
    expect(isValidSender('HAMLET Team <hello@hamlet.rest>')).toBe(true);
    expect(isValidSender('HAMLET <hello@hamlet.rest>\r\nBcc: a@b.co')).toBe(false);
  });
});
