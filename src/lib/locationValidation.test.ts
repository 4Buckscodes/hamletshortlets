import { describe, expect, it } from 'vitest';
import { validateLagosLocationConsistency } from './locationValidation';

describe('Lagos listing location consistency', () => {
  it('accepts a matching Ikate neighbourhood and Ikate address', () => {
    expect(validateLagosLocationConsistency('Ikate', 'Lekki-ikate, Lagos')).toMatchObject({
      ok: true,
    });
  });

  it('accepts the Lekki corridor when the address names Ikate or Oniru', () => {
    expect(validateLagosLocationConsistency('Lekki Phase 1', 'Ikate, Lekki, Lagos').ok).toBe(true);
    expect(validateLagosLocationConsistency('Ikate', 'Oniru, Lekki, Lagos').ok).toBe(true);
  });

  it('flags a Victoria Island selection when the address clearly identifies Ikate', () => {
    const result = validateLagosLocationConsistency('Victoria Island', 'Lekki-ikate, Lagos');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('Victoria Island');
    expect(result.message).toContain('Ikate');
  });

  it('flags an Ikate selection when the address clearly identifies Victoria Island', () => {
    const result = validateLagosLocationConsistency('Ikate', '14 Adeola Odeku, Victoria Island, Lagos');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('Victoria Island');
  });

  it('does not block an address that contains no recognised neighbourhood', () => {
    expect(validateLagosLocationConsistency('Yaba', '12 Herbert Macaulay Road, Lagos').ok).toBe(true);
  });

  it('does not infer neighbourhoods from a property title', () => {
    expect(validateLagosLocationConsistency('Victoria Island', '14 Adeola Odeku, Lagos').ok).toBe(true);
  });
});
