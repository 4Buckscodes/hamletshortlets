import { describe, expect, it } from 'vitest';
import { draftsToEssentials, quirksFromText } from './StayFileEditor';

const blank = { headline: '', note: '', status: '' as const, statusLabel: '' };

describe('Stay File editor helpers', () => {
  it('leaves out blank rows and drops a status that has no word', () => {
    const drafts = {
      power: { headline: ' Grid and inverter ', note: ' Lasts 8 hours ', status: 'warn' as const, statusLabel: 'Mostly steady' },
      water: { headline: 'Borehole', note: '', status: 'ok' as const, statusLabel: '' },
      internet: blank,
      cooling: blank,
      kitchen: blank,
      security: blank,
    };
    expect(draftsToEssentials(drafts)).toEqual([
      { key: 'power', headline: 'Grid and inverter', note: 'Lasts 8 hours', status: 'warn', status_label: 'Mostly steady' },
      { key: 'water', headline: 'Borehole', note: '', status: null, status_label: null },
    ]);
  });

  it('reads one quirk per line', () => {
    expect(quirksFromText(' Pump at 6 am \n\n  Loud on Thursdays ')).toEqual(['Pump at 6 am', 'Loud on Thursdays']);
  });
});
