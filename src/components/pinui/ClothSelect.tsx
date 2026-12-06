'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import './cloth-select.css';
type Props={value:string|number;onChange:(value:string)=>void;options?:number[];name?:string;label?:string};
export default function ClothSelect({value,onChange,options=[1,2,3,4,5,6,7,8,9,10],name,label='Guests'}:Props){
 const [open,setOpen]=useState(false); const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)}},[open]);
 const selected=Number(value)||1;
 return <div className="cloth-select" ref={root}><button type="button" className="cloth-select__trigger" aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Users size={17}/><span>{selected} {selected===1?'guest':'guests'}</span><ChevronDown size={16}/></button>{name?<input type="hidden" name={name} value={selected}/>:null}{open?<div className="cloth-select__menu" role="listbox" aria-label={label}><b>{label}</b>{options.map(n=><button key={n} type="button" role="option" aria-selected={selected===n} className="cloth-select__option" onClick={()=>{onChange(String(n));setOpen(false)}}>{n} {n===1?'guest':'guests'}<span>{selected===n?'✓':''}</span></button>)}</div>:null}</div>;
}