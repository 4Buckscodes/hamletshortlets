import { describe, expect, it } from 'vitest';
import { greetingForHour, lagosClock } from './lagosClock';

describe('lagosClock', () => {
  it('reads the time in Lagos, one hour ahead of UTC', () => {
    expect(lagosClock(new Date('2026-12-22T20:42:00Z'))).toEqual({ time: '9:42 pm', night: true });
    expect(lagosClock(new Date('2026-12-22T23:05:00Z'))).toEqual({ time: '12:05 am', night: true });
    expect(lagosClock(new Date('2026-12-22T11:00:00Z'))).toEqual({ time: '12:00 pm', night: false });
  });

  it('changes between day and night at 6:30', () => {
    expect(lagosClock(new Date('2026-12-22T05:29:00Z')).night).toBe(true);
    expect(lagosClock(new Date('2026-12-22T05:30:00Z')).night).toBe(false);
    expect(lagosClock(new Date('2026-12-22T17:29:00Z')).night).toBe(false);
    expect(lagosClock(new Date('2026-12-22T17:30:00Z')).night).toBe(true);
  });
});

describe('greetingForHour', () => {
  it('covers the whole day', () => {
    expect([4, 5, 11, 12, 16, 17, 23, 0].map(greetingForHour)).toEqual([
      'Good evening.', 'Good morning.', 'Good morning.', 'Good afternoon.', 'Good afternoon.', 'Good evening.', 'Good evening.', 'Good evening.',
    ]);
  });
});
