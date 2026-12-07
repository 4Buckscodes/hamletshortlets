import { describe, expect, it } from 'vitest';
import { buildSubareaChips, subareaKey } from './areaSubareas';

describe('sub-area chips', () => {
  it('merges spellings, orders by count and keeps the commonest spelling', () => {
    const names = [
      ...Array(5).fill('Lekki Phase 1'), ...Array(2).fill('Lekki phase 1'),
      ...Array(4).fill('Ikate'), ...Array(3).fill('Oniru'),
    ];
    expect(buildSubareaChips(names)).toEqual([
      { key: 'lekki phase 1', label: 'Lekki Phase 1', count: 7 },
      { key: 'ikate', label: 'Ikate', count: 4 },
      { key: 'oniru', label: 'Oniru', count: 3 },
    ]);
  });

  it('skips sub-areas with fewer than three listings and blanks', () => {
    const chips = buildSubareaChips(['Ikate', 'Ikate', 'Ikate', 'Oniru', 'Oniru', 'Oniru', 'Rare', 'Rare', '', null, undefined]);
    expect(chips.map(c => c.label)).toEqual(['Ikate', 'Oniru']);
  });

  it('gives no chips when fewer than two sub-areas qualify', () => {
    expect(buildSubareaChips(Array(10).fill('Yaba'))).toEqual([]);
    expect(buildSubareaChips([])).toEqual([]);
  });

  it('caps the number of chips', () => {
    const names = Array.from({ length: 12 }, (_, i) => Array(3).fill(`Area ${i}`)).flat();
    expect(buildSubareaChips(names)).toHaveLength(8);
  });

  it('normalises keys', () => {
    expect(subareaKey('  Lekki   Phase 1 ')).toBe('lekki phase 1');
  });
});
