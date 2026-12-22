'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { m, AnimatePresence } from 'motion/react';
import './search-card.css';

export type SearchCardProps = {
  theme?: 'light' | 'dark';
  corner?: number;
  rows?: number;
  shortcut?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  suggestions?: readonly string[];
  placeholder?: string;
};

export default function SearchCard({
  theme = 'light', corner = 22, rows = 3, value, onChange, onSubmit,
  suggestions = ['Lekki', 'Victoria Island', 'Ikoyi', 'Yaba', 'Ikeja GRA'],
  placeholder = 'Where would you like to stay?',
}: SearchCardProps) {
  const [internal, setInternal] = useState(value ?? '');
  const [open, setOpen] = useState(false);
  // Opens on a click, typing or the down arrow, never on focus alone: a sheet that focuses its first field
  // must not cover its own dates and search button with suggestions.
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const current = value ?? internal;
  const matches = useMemo(() => suggestions.filter(item => !current || item.toLowerCase().includes(current.toLowerCase())).slice(0, Math.max(0, rows)), [current, rows, suggestions]);
  const update = (next: string) => { if (value === undefined) setInternal(next); onChange?.(next); };
  return (
    <div ref={root} className={`psearch psearch--hamlet${open ? ' psearch--open' : ''}`} data-theme={theme}>
      <div className={`psearch__card${open ? ' psearch__card--open' : ''}`} style={{ borderRadius: corner }}>
        <div className="psearch__bar">
          <Search size={18} aria-hidden="true" className="psearch__glass" />
          <input className="psearch__input" role="combobox" aria-haspopup="listbox" aria-controls={open && matches.length > 0 ? listId : undefined} value={current} placeholder={placeholder} aria-label="Enter a Lagos area" aria-expanded={open} aria-autocomplete="list" onClick={() => setOpen(true)} onChange={e => { update(e.target.value); setOpen(true); }} onKeyDown={e => { if (e.key === 'ArrowDown') setOpen(true); if (e.key === 'Enter') { e.preventDefault(); onSubmit?.(current); setOpen(false); } if (e.key === 'Escape') setOpen(false); }} />
          {current && <button type="button" className="psearch__close" aria-label="Clear destination" onClick={() => update('')}><X size={16}/></button>}
        </div>
        <AnimatePresence>
          {open && matches.length > 0 && <m.div className="psearch__body" initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}}>
            <div className="psearch__panel" id={listId} role="listbox" aria-label="Popular Lagos areas">
              <div className="psearch__head"><span className="psearch__head-label">{current ? 'Matching areas' : 'Popular in Lagos'}</span></div>
              {matches.map(area => <button type="button" role="option" aria-selected={current === area} className="psearch__suggestion" key={area} onClick={() => { update(area); setOpen(false); }}><span className="psearch__suggestion-mark"><MapPin size={16} aria-hidden="true" /></span><span><b>{area}</b><small>Shortlet stays in Lagos</small></span></button>)}
            </div>
          </m.div>}
        </AnimatePresence>
      </div>
    </div>
  );
}
