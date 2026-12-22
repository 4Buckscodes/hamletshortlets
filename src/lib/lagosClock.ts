export interface LagosClock {
  /** "9:42 pm" */
  time: string;
  night: boolean;
}

/** The time in Lagos right now. Night runs from 6:30 pm to 6:30 am, close to sunset and sunrise there all year. */
export function lagosClock(now: Date = new Date()): LagosClock {
  // Lagos is UTC+1 all year, with no clock changes.
  const minutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 60) % 1440;
  const hour = Math.floor(minutes / 60);
  const time = `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
  return { time, night: minutes >= 1110 || minutes < 390 };
}

/** A greeting for the visitor's own time of day. */
export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning.';
  if (hour >= 12 && hour < 17) return 'Good afternoon.';
  return 'Good evening.';
}
