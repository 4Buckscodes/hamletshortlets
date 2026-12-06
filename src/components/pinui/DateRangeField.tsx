'use client';

import { useMemo, useState } from 'react';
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

export default function DateRangeField({ start, end, minDate, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [choosingEnd, setChoosingEnd] = useState(Boolean(start && !end));
  const initial = start ? fromIso(start) : fromIso(minDate);
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const today = useMemo(() => fromIso(minDate), [minDate]);
  const firstDay = (new Date(month.getFullYear(), month.getMonth(), 1).getDay()+6)%7;
  const count = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
  const days = [...Array(firstDay).fill(null), ...Array.from({length:count},(_,i)=>i+1)];
  const format = (value:string) => value ? fromIso(value).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}) : 'Add date';
  const selectDay = (day:number) => {
    const value=iso(new Date(month.getFullYear(),month.getMonth(),day));
    if (!choosingEnd || !start || value <= start) {
      onChange(value,'');
      setChoosingEnd(true);
      return;
    }
    onChange(start,value);
    setChoosingEnd(false);
    setOpen(false);
  };
  const inRange = (day:number) => {
    if (!start || !end) return false;
    const value=iso(new Date(month.getFullYear(),month.getMonth(),day));
    return value > start && value < end;
  };
  return <div className="hamlet-date-range">
    <span className="hamlet-date-range__label">Stay dates</span>
    <button type="button" className="hamlet-date-range__trigger" aria-expanded={open} aria-haspopup="dialog" onClick={()=>{setChoosingEnd(Boolean(start&&!end));setOpen(v=>!v)}}>
      <CalendarDays size={19} aria-hidden="true"/>
      <span className="hamlet-date-range__values">
        <span><small>Check-in</small><b>{format(start)}</b></span>
        <i aria-hidden="true">→</i>
        <span><small>Check-out</small><b>{format(end)}</b></span>
      </span>
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    {open && typeof document !== 'undefined' ? createPortal(<>
      <button type="button" className="hamlet-date-range__backdrop" aria-label="Close calendar" onClick={() => setOpen(false)} />
      <div className="hamlet-date-range__popover" role="dialog" aria-label="Choose check-in and check-out dates">
      <div className="hamlet-date-range__instructions">{choosingEnd ? 'Now choose your check-out date' : 'Choose your check-in date'}</div>
      <header><button type="button" aria-label="Previous month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))} disabled={month.getFullYear()===today.getFullYear()&&month.getMonth()===today.getMonth()}><ChevronLeft size={19}/></button><b>{month.toLocaleDateString('en-NG',{month:'long',year:'numeric'})}</b><button type="button" aria-label="Next month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><ChevronRight size={19}/></button></header>
      <div className="hamlet-date-range__week">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}</div>
      <div className="hamlet-date-range__grid">{days.map((day,index)=>day===null?<span key={`blank-${index}`}/>:<button key={day} type="button" disabled={iso(new Date(month.getFullYear(),month.getMonth(),day))<minDate || (choosingEnd && Boolean(start) && iso(new Date(month.getFullYear(),month.getMonth(),day))<=start)} data-start={start===iso(new Date(month.getFullYear(),month.getMonth(),day))||undefined} data-end={end===iso(new Date(month.getFullYear(),month.getMonth(),day))||undefined} data-range={inRange(day)||undefined} onClick={()=>selectDay(day)}>{day}</button>)}</div>
      <footer><button type="button" onClick={()=>{onChange('','');setChoosingEnd(false)}}>Clear dates</button><button type="button" className="hamlet-date-range__done" onClick={()=>setOpen(false)}>{start&&end?'Done':'Close'}</button></footer>
      </div>
    </>, document.body) : null}
  </div>;
}
