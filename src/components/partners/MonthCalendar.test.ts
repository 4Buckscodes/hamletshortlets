import { describe, expect, it } from 'vitest';
import { addDays, nightsOf } from './MonthCalendar';

describe('month calendar helpers', () => {
  it('counts nights up to but not including check-out', () => {
    expect(nightsOf('2026-12-31', '2027-01-02')).toEqual(['2026-12-31', '2027-01-01']);
    expect(nightsOf('2026-12-05', '2026-12-05')).toEqual([]);
  });
  it('adds days across month ends', () => {
    expect(addDays('2026-02-28', 1)).toBe('2027-03-01'.replace('2027', '2026'));
  });
});
