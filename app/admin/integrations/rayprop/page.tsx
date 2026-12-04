'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { AdminNav } from '../../admin-nav';

type CatalogueState = { name: string; listing_count: number };

type Listing = {
  id?: string;
  unique_listing_id?: string;
  title?: string;
  city?: string;
  state?: string;
  neighborhood?: string;
  property_category?: string;
  bedrooms?: number;
  bathrooms?: number;
  max_guests?: number;
  price_per_night?: number;
  currency?: string;
  minimum_stay?: number;
  amenities?: string[];
  listing_images?: Array<{ image_url?: string; is_primary?: boolean }>;
};

const money = (kobo?: number) => typeof kobo === 'number'
  ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(kobo / 100)
  : 'Price unavailable';

export default function RayPropIntegrationPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listings, setListings] = useState<Listing[]>([]);
  const [states, setStates] = useState<CatalogueState[]>([]);
  const [statesLoading, setStatesLoading] = useState(false);
  const [statesError, setStatesError] = useState('');
  const [statesScanned, setStatesScanned] = useState(0);
  const [city, setCity] = useState('Lagos');
  const [neighborhood, setNeighborhood] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    let alive = true;
    async function check() {
      if (!db) { setError('HAMLET database connection is not configured.'); return; }
      const { data } = await db.auth.getSession();
      if (!data.session?.user) { window.location.assign('/signin?next=/admin/integrations/rayprop'); return; }
      const { data: profile } = await db.from('profiles').select('role,account_status').eq('id', data.session.user.id).maybeSingle();
      if (!alive) return;
      const isAdmin = profile?.role === 'admin' && profile?.account_status === 'active';
      setAllowed(isAdmin);
      if (isAdmin) {
        setStatesLoading(true);
        setStatesError('');
        const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        if (!baseUrl || !publishableKey) {
          setStatesError('The catalogue connection is not configured.');
          setStatesLoading(false);
          return;
        }
        try {
          const response = await fetch(`${baseUrl}/functions/v1/rayprop-public-listings?resource=states`, {
            method: 'GET',
            headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}` },
          });
          const payload = await response.json();
          if (!response.ok || !payload?.ok || !Array.isArray(payload.states)) {
            throw new Error(payload?.error || 'Could not load states from the RayProp API.');
          }
          if (!alive) return;
          setStates(payload.states as CatalogueState[]);
          setStatesScanned(Number(payload.total_listings_scanned) || 0);
        } catch (err) {
          if (alive) setStatesError(err instanceof Error ? err.message : 'Could not load API states.');
        } finally {
          if (alive) setStatesLoading(false);
        }
      }
    }
    void check();
    return () => { alive = false; };
  }, [db]);

  const search = useCallback(async () => {
    if (!db || !allowed || loading) return;
    setLoading(true); setError(''); setSearched(true);
    try {
      const { data, error: invokeError } = await db.functions.invoke('rayprop-listings', {
        body: { city, neighborhood, bedrooms: bedrooms === '' ? undefined : Number(bedrooms), limit: 20 },
      });
      if (invokeError) throw new Error(invokeError.message || 'Could not load listings.');
      if (!data?.ok) throw new Error(data?.error || 'Could not load listings.');
      setListings(Array.isArray(data.data) ? data.data as Listing[] : []);
    } catch (err) {
      setListings([]);
      setError(err instanceof Error ? err.message : 'Could not load listings.');
    } finally { setLoading(false); }
  }, [db, allowed, loading, city, neighborhood, bedrooms]);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="eyebrow">HAMLET supply operations</p><h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">Property catalogue connection</h1><p className="mt-2 text-sm text-ink-600">Private sandbox preview. These results are not published to guests or saved to HAMLET's live inventory.</p></div>
          {allowed && <AdminNav current="integrations" />}
        </div>
        {!allowed ? <p className="mt-8 text-sm text-red-800">Administrator access required.</p> : (
          <>
            <section aria-labelledby="rayprop-states-heading" className="mt-7 rounded-3xl border border-ink-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">API catalogue coverage</p>
                  <h2 id="rayprop-states-heading" className="serif mt-1 text-2xl font-medium text-ink-900">States available from RayProp</h2>
                  <p className="mt-1 text-sm text-ink-600">Loaded automatically from the API catalogue, across its paginated listings.</p>
                </div>
                <span className="rounded-full bg-ink-50 px-3 py-1 text-xs font-semibold text-ink-600">Cached for 1 hour</span>
              </div>
              {statesLoading ? (
                <p role="status" className="mt-5 text-sm text-ink-500">Loading all catalogue states…</p>
              ) : statesError ? (
                <p role="alert" className="mt-5 text-sm text-red-700">{statesError}</p>
              ) : states.length > 0 ? (
                <>
                  <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {states.map(state => (
                      <div key={state.name} className="flex items-center justify-between gap-3 rounded-xl border border-ink-100 bg-ink-50/50 px-3 py-2.5">
                        <span className="text-sm font-semibold text-ink-900">{state.name}</span>
                        <span className="shrink-0 text-xs text-ink-500">{state.listing_count.toLocaleString('en-NG')} listings</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-ink-500">{states.length} states · {statesScanned.toLocaleString('en-NG')} API listings scanned</p>
                </>
              ) : (
                <p className="mt-5 text-sm text-ink-500">The API did not return any state values in its current catalogue.</p>
              )}
            </section>
            <section className="mt-7 rounded-3xl border border-ink-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-semibold text-ink-600">City<input value={city} onChange={e => setCity(e.target.value)} className="mt-2 w-full rounded-xl border border-ink-200 px-3 py-3 text-sm text-ink-900" /></label>
                <label className="text-xs font-semibold text-ink-600">Neighbourhood (optional)<input value={neighborhood} onChange={e => setNeighborhood(e.target.value)} placeholder="Lekki, Ikeja, Victoria Island…" className="mt-2 w-full rounded-xl border border-ink-200 px-3 py-3 text-sm text-ink-900" /></label>
                <label className="text-xs font-semibold text-ink-600">Bedrooms (optional)<select value={bedrooms} onChange={e => setBedrooms(e.target.value)} className="mt-2 w-full rounded-xl border border-ink-200 px-3 py-3 text-sm text-ink-900"><option value="">Any</option>{[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n} bedrooms</option>)}</select></label>
              </div>
              <button onClick={() => void search()} disabled={loading || !city.trim()} className="primary-button mt-5 min-h-[44px] disabled:opacity-50">{loading ? 'Searching catalogue…' : 'Search properties'}</button>
              {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            </section>
            {searched && !loading && !error && <p className="mt-6 text-sm text-ink-600">{listings.length} sandbox properties returned. Prices below are converted from kobo to naira.</p>}
            <section className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((item, index) => {
                const image = item.listing_images?.find(i => i.is_primary)?.image_url || item.listing_images?.[0]?.image_url;
                return <article key={item.id || item.unique_listing_id || index} className="overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-sm">
                  {image ? <img src={image} alt="" className="h-52 w-full object-cover" loading="lazy" /> : <div className="flex h-52 items-center justify-center bg-ink-50 text-sm text-ink-400">Image unavailable</div>}
                  <div className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-ink-500">HAMLET property preview</p><h2 className="serif mt-2 text-xl font-medium text-ink-900">{item.title || 'Shortlet apartment'}</h2><p className="mt-1 text-sm text-ink-600">{[item.neighborhood, item.city, item.state].filter(Boolean).join(', ')}</p><p className="mt-4 text-lg font-bold text-ink-900">{money(item.price_per_night)} <span className="text-xs font-normal text-ink-500">per night</span></p><p className="mt-2 text-xs text-ink-600">{item.bedrooms ?? '—'} bedrooms · {item.bathrooms ?? '—'} bathrooms · Up to {item.max_guests ?? '—'} guests</p>{item.amenities?.length ? <p className="mt-3 line-clamp-2 text-xs text-ink-500">{item.amenities.slice(0,5).join(' · ')}</p> : null}</div>
                </article>;
              })}
            </section>
            {searched && !loading && !error && listings.length === 0 && <div className="mt-5 rounded-2xl border border-dashed border-ink-300 bg-white p-8 text-center text-sm text-ink-500">No sandbox properties matched this search.</div>}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
