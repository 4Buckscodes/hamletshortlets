'use client';
import {useState} from 'react';
import {CalendarDays,ChevronDown} from 'lucide-react';
import CalendarCard from './CalendarCard';
import './calendar-field.css';
type Props={label:string;value?:string;minDate?:string;maxDate?:string;onChange:(date:Date)=>void};
export default function CalendarField({label,value,minDate,maxDate,onChange}:Props){
 const [open,setOpen]=useState(false);
 const display=value?new Date(value+'T00:00:00').toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}):'Add date';
 return <div className="hamlet-calendar-field"><span className="hamlet-calendar-field__label">{label}</span><button type="button" className="hamlet-calendar-field__trigger" aria-expanded={open} aria-haspopup="dialog" onClick={()=>setOpen(v=>!v)}><CalendarDays size={17}/><span>{display}</span><ChevronDown size={16}/></button>{open?<div className="hamlet-calendar-field__panel" role="dialog" aria-label={'Choose '+label.toLowerCase()+' date'}><CalendarCard theme="light" value={value||undefined} minDate={minDate} maxDate={maxDate} onChange={date=>{onChange(date);setOpen(false)}}/></div>:null}</div>;
}