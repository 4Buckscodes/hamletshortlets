import { describe, expect, it } from 'vitest';
import { buildSubareaChips, canonicalSubarea, subareaKey } from './areaSubareas';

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

  it('puts Magodo Phase 2 under Magodo', () => {
    expect(canonicalSubarea('Magodo Phase 2')).toBe('Magodo');
    expect(subareaKey('Magodo Phase 1')).toBe('magodo');
  });

  it('puts everything Maryland under Maryland', () => {
    expect(canonicalSubarea('Mende Maryland')).toBe('Maryland');
    expect(canonicalSubarea('maryland')).toBe('Maryland');
    expect(subareaKey('Mende Maryland')).toBe(subareaKey('Maryland'));
    const chips = buildSubareaChips([
      ...Array(7).fill('Mende Maryland'), ...Array(6).fill('Maryland'), ...Array(4).fill('Ikeja GRA'),
    ]);
    expect(chips).toEqual([
      { key: 'maryland', label: 'Maryland', count: 13 },
      { key: 'ikeja gra', label: 'Ikeja GRA', count: 4 },
    ]);
  });

  it('normalises keys', () => {
    expect(subareaKey('  Lekki   Phase 1 ')).toBe('lekki phase 1');
  });
});
