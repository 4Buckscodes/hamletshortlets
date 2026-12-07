import { describe, expect, it } from 'vitest';
import { buildSubareaChips, canonicalSubarea, subareaKey } from './areaSubareas';

describe('sub-area chips', () => {
  it('merges spellings, orders by count and keeps the commonest spelling', () => {
    const names = [
      ...Array(5).fill('Oniru Estate'), ...Array(2).fill('Oniru estate'),
      ...Array(4).fill('Ikate'), ...Array(3).fill('Oniru'),
    ];
    expect(buildSubareaChips(names)).toEqual([
      { key: 'oniru estate', label: 'Oniru Estate', count: 7 },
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

  it('puts Lekki Phase 1 and 2 under Lekki', () => {
    expect(canonicalSubarea('Lekki Phase 1')).toBe('Lekki');
    expect(subareaKey('lekki phase1')).toBe('lekki');
    expect(canonicalSubarea('Lekki Phase 2')).toBe('Lekki');
    expect(subareaKey('Lekki phase 2')).toBe('lekki');
    expect(canonicalSubarea('Lekki Phase 3')).toBe('Lekki Phase 3');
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
    expect(subareaKey('  Oniru   Estate ')).toBe('oniru estate');
  });
});
