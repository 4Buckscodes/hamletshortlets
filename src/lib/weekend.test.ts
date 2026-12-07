import { describe, expect, it } from 'vitest';
import { upcomingWeekend } from './weekend';

describe('upcomingWeekend', () => {
  it('gives the next Friday to Sunday from a weekday', () => {
    expect(upcomingWeekend('2026-12-07')).toEqual({ checkIn: '2026-12-11', checkOut: '2026-12-13' }); // Monday
    expect(upcomingWeekend('2026-12-10')).toEqual({ checkIn: '2026-12-11', checkOut: '2026-12-13' }); // Thursday
  });
  it('uses this Friday on a Friday', () => {
    expect(upcomingWeekend('2026-12-11')).toEqual({ checkIn: '2026-12-11', checkOut: '2026-12-13' });
  });
  it('uses today on a Saturday, so the check-in is not in the past', () => {
    expect(upcomingWeekend('2026-12-12')).toEqual({ checkIn: '2026-12-12', checkOut: '2026-12-13' });
  });
  it('moves to next weekend on a Sunday', () => {
    expect(upcomingWeekend('2026-12-13')).toEqual({ checkIn: '2026-12-18', checkOut: '2026-12-20' });
  });
});
