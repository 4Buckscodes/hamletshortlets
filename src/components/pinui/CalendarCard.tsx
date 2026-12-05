'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './calendar-card.css';

export type CalendarCardProps = {
  defaultDate?: Date;
  value?: Date | string;
  minDate?: Date | string;
  maxDate?: Date | string;
  theme?: 'light' | 'dark';
  onChange?: (date: Date) => void;
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const parse = (value?: Date | string) => value ? startOfDay(value instanceof Date ? value : new Date(`${value}T00:00:00`)) : null;
const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export default function CalendarCard({ defaultDate, value, minDate, maxDate, theme = 'light', onChange }: CalendarCardProps) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [internal, setInternal] = useState(() => parse(defaultDate) ?? today);
  const selected = parse(value) ?? internal;
  const [month, setMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  useEffect(() => { if (value) setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1)); }, [value]);
  const min = parse(minDate), max = parse(maxDate);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const cells = [...Array(offset).fill(null), ...Array.from({length:days},(_,i)=>i+1)];
  const change = (day: number) => {
    const next = new Date(month.getFullYear(), month.getMonth(), day);
    if ((min && next < min) || (max && next > max)) return;
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  const shiftMonth = (by:number) => setMonth(new Date(month.getFullYear(), month.getMonth()+by, 1));
  return <div className="pcal" data-theme={theme}>
    <div className="pcal__shell"><div className="pcal__card">
      <header className="pcal__head"><div className="pcal__title"><strong className="pcal__day">{selected.getDate()}</strong><span className="pcal__month">{selected.toLocaleDateString('en-NG',{month:'long',year:'numeric'})}</span></div>
      <div className="pcal__nav"><button type="button" aria-label="Previous month" onClick={()=>shiftMonth(-1)}><ChevronLeft size={18}/></button><button type="button" aria-label="Next month" onClick={()=>shiftMonth(1)}><ChevronRight size={18}/></button></div></header>
      <div className="pcal__week">{['M','T','W','T','F','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div>
      <div className="pcal__gridWrap"><div className="pcal__grid">{cells.map((day,i)=>day===null?<span className="pcal__cell" key={`blank-${i}`}/>:<button key={day} type="button" className="pcal__cell pcal__date" data-selected={same(selected,new Date(month.getFullYear(),month.getMonth(),day))||undefined} data-today={same(today,new Date(month.getFullYear(),month.getMonth(),day))||undefined} disabled={(!!min&&new Date(month.getFullYear(),month.getMonth(),day)<min)||(!!max&&new Date(month.getFullYear(),month.getMonth(),day)>max)} onClick={()=>change(day)}>{day}</button>)}</div></div>
    </div></div>
  </div>;
}
