'use client';

const DAY = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function isoDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number) {
  return isoDate(Date.parse(`${iso}T00:00:00Z`) + n * DAY);
}
/** Every night from start (inclusive) to end (exclusive, the check-out day). */
export function nightsOf(start: string, end: string) {
  const out: string[] = [];
  for (let d = start, i = 0; d < end && i < 800; d = addDays(d, 1), i++) out.push(d);
  return out;
}

type Props = {
  /** First day of the shown month, YYYY-MM-01. */
  month: string;
  today: string;
  blocked: Set<string>;
  booked: Set<string>;
  canPrev: boolean;
  canNext: boolean;
  disabled?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggle: (night: string) => void;
};

/** "4 December, Friday": starts with the number shown, so saying or hearing it matches the screen. */
function spokenDay(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-NG', { ...options, timeZone: 'UTC' });
  return `${Number(iso.slice(8))} ${part({ month: 'long' })}, ${part({ weekday: 'long' })}`;
}

export function MonthCalendar({ month, today, blocked, booked, canPrev, canNext, disabled, onPrev, onNext, onToggle }: Props) {
  const first = Date.parse(`${month}T00:00:00Z`);
  const label = new Date(first).toLocaleDateString('en-NG', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(new Date(first).getUTCFullYear(), new Date(first).getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => addDays(month, i))];
  return (
    <div className="mc">
      <div className="mc-head">
        <button type="button" onClick={onPrev} disabled={!canPrev} aria-label="Previous month">‹</button>
        <h2>{label}</h2>
        <button type="button" onClick={onNext} disabled={!canNext} aria-label="Next month">›</button>
      </div>
      <div className="mc-grid" role="group" aria-label={label}>
        {WEEKDAYS.map(w => <span key={w} className="mc-wd" aria-hidden="true">{w}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const locked = d <= today;
          const isBooked = booked.has(d);
          const isBlocked = blocked.has(d);
          const cls = ['mc-day', locked && 'is-past', isBooked && 'is-booked', isBlocked && !isBooked && 'is-blocked', d === today && 'is-today'].filter(Boolean).join(' ');
          return (
            <button
              key={d}
              type="button"
              className={cls}
              disabled={locked || isBooked || disabled}
              aria-pressed={isBlocked}
              aria-label={`${spokenDay(d)}${isBooked ? ', booked' : isBlocked ? ', blocked' : ', open'}`}
              onClick={() => onToggle(d)}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      <ul className="mc-key">
        <li><i className="mc-k-open" />Open</li>
        <li><i className="mc-k-blocked" />Blocked by you</li>
        <li><i className="mc-k-booked" />Guest stay</li>
      </ul>
    </div>
  );
}
