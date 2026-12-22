'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
  start: string;
  end: string;
  minDate: string;
  onChange: (start: string, end: string) => void;
};

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const fromIso = (value: string) => new Date(`${value}T00:00:00`);

const shift = (value: string, days: number) => { const date = fromIso(value); date.setDate(date.getDate() + days); return iso(date); };
const shiftMonth = (value: string, months: number) => {
  const date = fromIso(value);
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return iso(new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), last)));
};

/**
 * Check-in and check-out in one calendar. It opens as a dialog that takes focus: arrows move by day and week, Page Up
 * and Page Down by month, Home and End to the ends of the week, Enter picks, and Escape closes only the calendar.
 */
export default function DateRangeField({ start, end, minDate, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [choosingEnd, setChoosingEnd] = useState(Boolean(start && !end));
  const initial = start ? fromIso(start) : fromIso(minDate);
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  // The day the arrow keys are on. Only this day takes a Tab stop.
  const [cursor, setCursor] = useState('');
  const moveFocus = useRef(false);
  const today = useMemo(() => fromIso(minDate), [minDate]);
  const firstDay = (new Date(month.getFullYear(), month.getMonth(), 1).getDay()+6)%7;
  const count = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
  const days = [...Array(firstDay).fill(null), ...Array.from({length:count},(_,i)=>i+1)];
  const format = (value:string) => value ? fromIso(value).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}) : 'Add date';
  const earliest = choosingEnd && start ? shift(start, 1) : minDate;
  const goTo = (value: string) => {
    const next = value < earliest ? earliest : value;
    const date = fromIso(next);
    moveFocus.current = true;
    setCursor(next);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  };
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const endNext = Boolean(start && !end);
    setChoosingEnd(endNext);
    const first = endNext ? shift(start, 1) : start && start >= minDate ? start : minDate;
    const date = fromIso(first);
    moveFocus.current = true;
    setCursor(first);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popoverRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [open, cursor, month, choosingEnd]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The calendar can sit over a sheet that also listens for these keys.
    event.stopPropagation();
    if (event.key === 'Escape') { close(); return; }
    if (event.key === 'Tab') {
      const stops = Array.from(popoverRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])') ?? []);
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
      return;
    }
    const on = (event.target as HTMLElement).dataset.day;
    if (!on) return;
    const weekday = (fromIso(on).getDay() + 6) % 7;
    const next = ({
      ArrowLeft: () => shift(on, -1), ArrowRight: () => shift(on, 1), ArrowUp: () => shift(on, -7), ArrowDown: () => shift(on, 7),
      Home: () => shift(on, -weekday), End: () => shift(on, 6 - weekday), PageUp: () => shiftMonth(on, -1), PageDown: () => shiftMonth(on, 1),
    } as Record<string, () => string>)[event.key];
    if (!next) return;
    event.preventDefault();
    goTo(next());
  };
  // Starts with the number on screen, then what a sighted visitor reads from the grid.
  const spoken = (value: string) => {
    const date = fromIso(value);
    const mark = value === start ? ', check-in' : value === end ? ', check-out' : '';
    return `${date.getDate()} ${date.toLocaleDateString('en-NG', { month: 'long' })}, ${date.toLocaleDateString('en-NG', { weekday: 'long' })}${mark}`;
  };
  const monthDays = Array.from({ length: count }, (_, i) => iso(new Date(month.getFullYear(), month.getMonth(), i + 1)));
  const tabStop = monthDays.includes(cursor) && cursor >= earliest ? cursor : monthDays.find(value => value >= earliest);
  const selectDay = (day:number) => {
    const value=iso(new Date(month.getFullYear(),month.getMonth(),day));
    if (!choosingEnd || !start || value <= start) {
      onChange(value,'');
      setChoosingEnd(true);
      const next = shift(value, 1);
      const date = fromIso(next);
      moveFocus.current = true;
      setCursor(next);
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
      return;
    }
    onChange(start,value);
    setChoosingEnd(false);
    close();
  };
  const inRange = (day:number) => {
    if (!start || !end) return false;
    const value=iso(new Date(month.getFullYear(),month.getMonth(),day));
    return value > start && value < end;
  };
  return <div className="hamlet-date-range">
    <span className="hamlet-date-range__label">Stay dates</span>
    <button ref={triggerRef} type="button" className="hamlet-date-range__trigger" aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
      <CalendarDays size={19} aria-hidden="true"/>
      <span className="hamlet-date-range__values">
        <span><small>Check-in</small><b>{format(start)}</b></span>
        <i aria-hidden="true">→</i>
        <span><small>Check-out</small><b>{format(end)}</b></span>
      </span>
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    {open && typeof document !== 'undefined' ? createPortal(<>
      <button type="button" className="hamlet-date-range__backdrop" aria-label="Close calendar" tabIndex={-1} onClick={close} />
      <div ref={popoverRef} onKeyDown={onKeyDown} className="hamlet-date-range__popover" role="dialog" aria-modal="true" aria-label="Choose check-in and check-out dates">
      <div className="hamlet-date-range__instructions" role="status">{choosingEnd ? 'Now choose your check-out date' : 'Choose your check-in date'}</div>
      <header><button type="button" aria-label="Previous month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))} disabled={month.getFullYear()===today.getFullYear()&&month.getMonth()===today.getMonth()}><ChevronLeft size={19}/></button><b aria-live="polite">{month.toLocaleDateString('en-NG',{month:'long',year:'numeric'})}</b><button type="button" aria-label="Next month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><ChevronRight size={19}/></button></header>
      <div className="hamlet-date-range__week" aria-hidden="true">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}</div>
      <div className="hamlet-date-range__grid">{days.map((day,index)=>{
        if (day===null) return <span key={`blank-${index}`}/>;
        const value = monthDays[day-1];
        return <button key={day} type="button" data-day={value} aria-label={spoken(value)} tabIndex={value===tabStop ? 0 : -1} disabled={value<earliest} data-start={start===value||undefined} data-end={end===value||undefined} data-range={inRange(day)||undefined} onClick={()=>selectDay(day)}>{day}</button>;
      })}</div>
      <footer><button type="button" onClick={()=>{onChange('','');setChoosingEnd(false)}}>Clear dates</button><button type="button" className="hamlet-date-range__done" onClick={close}>{start&&end?'Done':'Close'}</button></footer>
      </div>
    </>, document.body) : null}
  </div>;
}
