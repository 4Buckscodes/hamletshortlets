'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { FIELD_INPUT_CLASS, FormField } from '@/components/forms/ProgressiveFormPrimitives';
import { PLACE_CATEGORY_LABELS } from '@/lib/stayFile';
import '@/components/admin/admin-desk.css';

type Place = {
  id: string;
  area: string;
  category: string;
  name: string;
  note: string;
  distance_label: string;
  sort_order: number;
  active: boolean;
  reviewed_at: string;
};

type Draft = {
  id: string | null;
  area: string;
  category: string;
  name: string;
  note: string;
  distance: string;
  sortOrder: string;
  active: boolean;
};

const EMPTY: Draft = { id: null, area: '', category: 'eat', name: '', note: '', distance: '', sortOrder: '0', active: true };

export default function AdminPlacesPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [propertyAreas, setPropertyAreas] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Area guides are not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/places');
      return;
    }
    const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);
    const [placesRes, areasRes] = await Promise.all([
      db
        .from('area_guide_places')
        .select('id,area,category,name,note,distance_label,sort_order,active,reviewed_at')
        .order('area')
        .order('sort_order'),
      db.from('properties').select('area').eq('status', 'approved'),
    ]);
    if (placesRes.error) {
      setError('Could not load places. If this is new, apply the Stay File migration first.');
    } else {
      setPlaces((placesRes.data ?? []) as Place[]);
      setError('');
    }
    setPropertyAreas([...new Set(((areasRes.data ?? []) as Array<{ area: string }>).map(r => r.area).filter(Boolean))].sort());
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, Place[]>();
    for (const place of places) map.set(place.area, [...(map.get(place.area) ?? []), place]);
    return [...map.entries()];
  }, [places]);

  const areaOptions = useMemo(
    () => [...new Set([...propertyAreas, ...places.map(p => p.area)])].sort(),
    [propertyAreas, places],
  );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(prev => ({ ...prev, [key]: value }));

  async function persist(next: Draft, message: string) {
    if (!db) return;
    setError('');
    setNotice('');
    if (!next.area.trim() || !next.name.trim()) {
      setError('Add an area and a name.');
      return;
    }
    setSaving(true);
    const { error: rpcError } = await db.rpc('admin_save_area_place', {
      place_id: next.id,
      place_area: next.area,
      place_category: next.category,
      place_name: next.name,
      place_note: next.note,
      place_distance_label: next.distance,
      place_sort_order: Number.parseInt(next.sortOrder, 10) || 0,
      place_active: next.active,
    });
    setSaving(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice(message);
    setDraft(EMPTY);
    await load();
  }

  const toDraft = (p: Place): Draft => ({
    id: p.id,
    area: p.area,
    category: p.category,
    name: p.name,
    note: p.note,
    distance: p.distance_label,
    sortOrder: String(p.sort_order),
    active: p.active,
  });

  return (
    <main className="hm-main hm-workspace">
      <header className="ad-head">
        <div>
          <p className="eyebrow">Supply</p>
          <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">Area guides</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-600">
            Places guests see under &ldquo;Around you&rdquo; in their Stay File. They are set per area, not per listing,
            and match a listing&rsquo;s area name exactly (ignoring capital letters). Only add places someone at HAMLET has checked.
          </p>
        </div>
      </header>

      {error && <p role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">{error}</p>}
      {notice && <p role="status" className="ad-note mt-5">{notice}</p>}

      {loading ? (
        <p className="mt-8 text-sm text-ink-600">Loading…</p>
      ) : !allowed ? (
        <p className="ad-note ad-note-bad">Administrator access required.</p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            {grouped.length === 0 ? (
              <p className="rounded-3xl border border-ink-100 bg-white p-6 text-sm text-ink-600">
                No places yet. Add the first one; guests in that area see it in their Stay File.
              </p>
            ) : (
              grouped.map(([area, rows]) => (
                <section key={area} className="rounded-3xl border border-ink-100 bg-white p-6">
                  <h2 className="serif m-0 text-xl font-medium text-ink-900">{area}</h2>
                  <ul className="m-0 mt-3 list-none divide-y divide-ink-100 p-0 text-sm">
                    {rows.map(place => (
                      <li key={place.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                        <div className={place.active ? '' : 'opacity-60'}>
                          <p className="m-0 font-semibold text-ink-900">
                            {place.name}
                            {!place.active && <span className="ml-2 text-xs font-normal text-ink-500">Hidden from guests</span>}
                          </p>
                          <p className="m-0 text-xs text-ink-600">
                            {[PLACE_CATEGORY_LABELS[place.category] ?? place.category, place.distance_label].filter(Boolean).join(' · ')}
                          </p>
                          {place.note && <p className="m-0 mt-1 text-xs text-ink-600">{place.note}</p>}
                        </div>
                        <div className="flex gap-2">
                          <button type="button" className="hm-btn hm-btn-ghost" onClick={() => setDraft(toDraft(place))}>Edit</button>
                          <button
                            type="button"
                            className="hm-btn hm-btn-ghost"
                            disabled={saving}
                            onClick={() => void persist({ ...toDraft(place), active: !place.active }, place.active ? 'Hidden from guests.' : 'Shown to guests.')}
                          >
                            {place.active ? 'Hide' : 'Show'}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>

          <form
            className="h-fit space-y-4 rounded-3xl border border-ink-100 bg-white p-6"
            onSubmit={event => {
              event.preventDefault();
              void persist(draft, draft.id ? 'Place updated.' : 'Place added.');
            }}
          >
            <h2 className="serif m-0 text-xl font-medium text-ink-900">{draft.id ? 'Edit place' : 'Add a place'}</h2>
            <FormField label="Area" hint="Must match the listing's area name.">
              {fieldProps => (
                <>
                  <input {...fieldProps} list="area-options" value={draft.area} onChange={e => set('area', e.target.value)} className={FIELD_INPUT_CLASS} />
                  <datalist id="area-options">{areaOptions.map(a => (<option key={a} value={a} />))}</datalist>
                </>
              )}
            </FormField>
            <FormField label="Kind of place">
              {fieldProps => (
                <select {...fieldProps} value={draft.category} onChange={e => set('category', e.target.value)} className={FIELD_INPUT_CLASS}>
                  {Object.entries(PLACE_CATEGORY_LABELS).map(([value, label]) => (<option key={value} value={value}>{label}</option>))}
                </select>
              )}
            </FormField>
            <FormField label="Name">
              {fieldProps => (<input {...fieldProps} maxLength={120} value={draft.name} onChange={e => set('name', e.target.value)} className={FIELD_INPUT_CLASS} />)}
            </FormField>
            <FormField label="How far" optional hint="For example: 8 min walk, or 10 min by car.">
              {fieldProps => (<input {...fieldProps} maxLength={60} value={draft.distance} onChange={e => set('distance', e.target.value)} className={FIELD_INPUT_CLASS} />)}
            </FormField>
            <FormField label="One useful line" optional hint="What a tired guest should know. Up to 240 characters.">
              {fieldProps => (<textarea {...fieldProps} rows={3} maxLength={240} value={draft.note} onChange={e => set('note', e.target.value)} className={FIELD_INPUT_CLASS} />)}
            </FormField>
            <FormField label="Order" optional hint="Lower numbers come first.">
              {fieldProps => (<input {...fieldProps} type="number" inputMode="numeric" value={draft.sortOrder} onChange={e => set('sortOrder', e.target.value)} className={FIELD_INPUT_CLASS} />)}
            </FormField>
            <label className="flex items-center gap-3 text-sm text-ink-900">
              <input type="checkbox" checked={draft.active} onChange={e => set('active', e.target.checked)} />
              Show to guests
            </label>
            <div className="flex gap-2">
              <button type="submit" className="hm-btn hm-btn-primary" disabled={saving}>{saving ? 'Saving…' : draft.id ? 'Save changes' : 'Add place'}</button>
              {draft.id && <button type="button" className="hm-btn hm-btn-ghost" onClick={() => setDraft(EMPTY)}>Cancel</button>}
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
