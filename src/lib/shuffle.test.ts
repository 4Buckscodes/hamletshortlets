import { describe, expect, it } from 'vitest';
import { shuffle, shufflePinningFirst } from './shuffle';

describe('shuffle', () => {
  it('keeps every item exactly once and does not change the original', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(items);
    expect([...out].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('gives different first items over many runs, so the same stays are not always first', () => {
    const firsts = new Set<number>();
    for (let i = 0; i < 200; i += 1) firsts.add(shuffle([1, 2, 3, 4, 5, 6, 7, 8])[0]);
    expect(firsts.size).toBeGreaterThan(4);
  });

  it('handles empty and single-item lists', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle(['a'])).toEqual(['a']);
  });
});

describe('shufflePinningFirst', () => {
  it('keeps the first item first and every item exactly once', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    for (let run = 0; run < 50; run += 1) {
      const out = shufflePinningFirst(items);
      expect(out[0]).toBe(1);
      expect([...out].sort()).toEqual(items);
    }
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('shufflePinningFirst with several pinned', () => {
  it('keeps the pinned items in place and shuffles only the rest', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (let run = 0; run < 50; run += 1) {
      const out = shufflePinningFirst(items, Math.random, 4);
      expect(out.slice(0, 4)).toEqual([1, 2, 3, 4]);
      expect([...out].sort((a, b) => a - b)).toEqual(items);
    }
  });
});
