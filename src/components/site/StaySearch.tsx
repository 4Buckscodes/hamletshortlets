'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import ClothSelect from '@/components/pinui/ClothSelect';
import DateRangeField from '@/components/pinui/DateRangeField';
import SearchCard from '@/components/pinui/SearchCard';
import { FocusedDrawer } from '@/components/forms/ProgressiveFormPrimitives';
import { Button } from '@/components/ui/Button';
import { LAGOS_AREAS } from '@/lib/areas';
import { formatTripDates } from '@/lib/discovery';
import { lagosIsoDateOffset } from '@/lib/pricing';
import { VoiceSearch } from './VoiceSearch';

export type StaySearchValue = { area: string; checkIn: string; checkOut: string; guests: number };

const GUEST_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20];

/**
 * The one stay search, used on the homepage and the stays page: a bar on wider screens, and on phones a pill
 * that opens the same fields in a sheet. Without `onSubmit` it is a plain form that opens /stays with the choices.
 */
export function StaySearch({
  value,
  onChange,
  submitLabel = 'Find my shortlet',
  onSubmit,
}: {
  value: StaySearchValue;
  onChange: (next: Partial<StaySearchValue>) => void;
  submitLabel?: string;
  /** Pages that filter as the guest types handle the button themselves (for example, scroll to the results). */
  onSubmit?: () => void;
}) {
  const today = useMemo(() => lagosIsoDateOffset(0), []);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { area, checkIn, checkOut, guests } = value;
  const areaText = area.trim() || 'Anywhere in Lagos';
  const tripText = `${checkIn && checkOut ? formatTripDates(checkIn, checkOut) : 'Add dates'} · ${guests} ${guests === 1 ? 'guest' : 'guests'}`;

  const form = (variant: 'inline' | 'sheet') => (
    <form
      action="/stays"
      method="get"
      className={`hp-search-form hp-search-form-${variant}`}
      role="search"
      aria-label="Search Lagos shortlets"
      onSubmit={event => {
        if (!onSubmit) return;
        event.preventDefault();
        setSheetOpen(false);
        onSubmit();
      }}
    >
      <div className="hp-field hp-field-wide">
        <span>Destination</span>
        <SearchCard theme="light" corner={18} rows={4} value={area} onChange={next => onChange({ area: next })} suggestions={LAGOS_AREAS} placeholder="Search Lagos areas" />
        <input type="hidden" name="area" value={area} />
        {variant === 'inline' && <VoiceSearch />}
      </div>
      <div className="hp-search-dates-guests">
        <div className="hp-search-range">
          <DateRangeField start={checkIn} end={checkOut} minDate={today} onChange={(start, end) => onChange({ checkIn: start, checkOut: end })} />
          <input type="hidden" name="checkIn" value={checkIn} />
          <input type="hidden" name="checkOut" value={checkOut} />
        </div>
        <div className="hp-field">
          <span>Guests</span>
          <ClothSelect name="guests" value={guests} onChange={next => onChange({ guests: Number(next) || 1 })} options={GUEST_OPTIONS} />
        </div>
      </div>
      <Button type="submit" className="hp-search-submit">{submitLabel}<ArrowRight size={16} aria-hidden="true" /></Button>
    </form>
  );

  return (
    <>
      <div className="hp-pill">
        <button type="button" className="hp-pill-open" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" aria-label={`Search Lagos shortlets: ${areaText}, ${tripText}`}>
          <Search size={20} aria-hidden="true" />
          <span className="hp-pill-text"><b>{areaText}</b><span>{tripText}</span></span>
        </button>
        <VoiceSearch />
      </div>
      {form('inline')}
      <FocusedDrawer open={sheetOpen} onClose={() => setSheetOpen(false)} title="Find a shortlet" subtitle="Where, when and how many">
        {form('sheet')}
      </FocusedDrawer>
    </>
  );
}
