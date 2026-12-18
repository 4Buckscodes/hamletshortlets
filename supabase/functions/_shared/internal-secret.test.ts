import { describe, expect, it } from 'vitest';
import { timingSafeStringEqual } from './internal-secret';

describe('internal dispatch secret comparison', () => {
  it('accepts an exact match', () => {
    expect(timingSafeStringEqual('a'.repeat(40), 'a'.repeat(40))).toBe(true);
  });

  it('rejects same-length values that differ at the first, middle, or last byte', () => {
    const expected = 'a'.repeat(40);
    for (const index of [0, 20, 39]) {
      const candidate = 'a'.repeat(index) + 'b' + 'a'.repeat(39 - index);
      expect(timingSafeStringEqual(expected, candidate)).toBe(false);
    }
  });

  it('rejects different lengths and handles UTF-8 byte sequences', () => {
    expect(timingSafeStringEqual('a'.repeat(40), 'a'.repeat(39))).toBe(false);
    expect(timingSafeStringEqual('秘密'.repeat(14), '秘密'.repeat(13) + '密密')).toBe(false);
  });
});
