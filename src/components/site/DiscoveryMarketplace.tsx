'use client';

import { trackMetaEvent } from '@/lib/analyticsConsent';
import { VoiceSearch } from '@/components/site/VoiceSearch';
import { optimizedImageProps } from '@/lib/optimizedImage';
import { PinPropertyCard } from '@/components/pinui/PinPropertyCard';
import { PartnerSharePropertyButton } from '@/components/pinui/PartnerSharePropertyButton';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Bath,
  Users,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ISLAND_AND_LEKKI_AREAS,
  MAINLAND_AREAS,
} from '@/lib/areas';
import {
  ACCOMMODATION_TYPE_OPTIONS,
  BEDROOM_FILTER_OPTIONS,
  DEFAULT_DISCOVERY_FILTERS,
  DISCOVERY_NEIGHBOURHOODS,
  DISCOVERY_SORT_OPTIONS,
  buildDiscoverySearchParams,
  filterAndSortApprovedStays,
  getActiveFilterBadges,
  validatePriceRange,
  validateStayDates,
  type ActiveFilterBadge,
  type DiscoveryFilterState,
  type DiscoverySortKey,
} from '@/lib/discovery';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { loadBrowserSupabase } from '@/lib/browser-supabase-lazy';
import { HAMLET_DOMESTIC_MARKUP_RATE, lagosIsoDateOffset } from '@/lib/pricing';
import { filterAndSortProviderStays } from '@/lib/providerFilters';
import {
  FocusedDrawer,
  StepperCounter,
} from '@/components/forms/ProgressiveFormPrimitives';
import { Button, Card, Chip, ChipRow, SectionHeader, StayGrid } from '@/components/ui';
import SearchCard from '@/components/pinui/SearchCard';
import { HomeAreaRail } from '@/components/site/HomeAreaRail';
import { useHideBrokenPhoto } from '@/components/pinui/useHideBrokenPhoto';
import { hasOwnStayPhoto, hasProviderStayPhoto } from '@/lib/stayPhotos';
import DateRangeField from '@/components/pinui/DateRangeField';
import ClothSelect from '@/components/pinui/ClothSelect';
import { GuestInterestPanel } from './GuestInterestPanel';
import { StayNightlyPrice } from './SiteShell';

export interface RayPropListingSummary {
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
  house_rules?: string[];
  listing_images?: Array<{ image_url?: string; is_primary?: boolean }>;
}

export interface DiscoveryMarketplaceProps {
  rayPropStates?: Array<{ name: string; listing_count: number }>;
  mode: 'homepage' | 'stays';
  approvedStays: PublicStayRecord[];
  rayPropStays?: RayPropListingSummary[];
  rayPropNextPage?: number | null;
  rayPropTotal?: number | null;
  initialFilters?: Partial<DiscoveryFilterState>;
  initialUnavailableIds?: string[] | null;
  availabilitySupported?: boolean;
  queryError?: boolean;
}

export function DiscoveryMarketplace({
  mode,
  approvedStays,
  rayPropStays = [],
  rayPropNextPage = null,
  rayPropTotal = null,
  rayPropStates = [],
  initialFilters,
  initialUnavailableIds = null,
  availabilitySupported = true,
  queryError = false,
}: DiscoveryMarketplaceProps) {
  const router = useRouter();
  const railRef = useRef<HTMLDivElement | null>(null);
  const todayIso = useMemo(() => lagosIsoDateOffset(0), []);

  const [filters, setFilters] = useState<DiscoveryFilterState>(() => ({
    ...DEFAULT_DISCOVERY_FILTERS,
    ...initialFilters,
  }));
  const initialProviderQueryKey = [
    initialFilters?.state || 'Lagos',
    initialFilters?.area || '',
    initialFilters?.minBedrooms || 0,
  ].join('|');
  const [providerInventory, setProviderInventory] = useState<RayPropListingSummary[]>(rayPropStays);
  const [providerNextPage, setProviderNextPage] = useState<number | null>(rayPropNextPage);
  const [providerTotal, setProviderTotal] = useState<number | null>(rayPropTotal);
  const [providerQueryKey, setProviderQueryKey] = useState(initialProviderQueryKey);
  const [providerInventoryError, setProviderInventoryError] = useState('');
  const activeProviderQueryKey = [
    filters.state || 'Lagos',
    filters.area || '',
    filters.minBedrooms || 0,
  ].join('|');
  const [providerLoadingMore, setProviderLoadingMore] = useState(false);
  // Busy while the filters changed and a fresh page is on its way, or while "load more" runs.
  const providerInventoryLoading = providerQueryKey !== activeProviderQueryKey || providerLoadingMore;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);

  const initialPairKey =
    initialFilters?.checkIn && initialFilters?.checkOut
      ? `${initialFilters.checkIn}|${initialFilters.checkOut}`
      : '';
  const [dateLookup, setDateLookup] = useState<{
    pairKey: string;
    ids: ReadonlySet<string> | null;
    supported: boolean;
  }>(() => ({
    pairKey: initialUnavailableIds !== null ? initialPairKey : '',
    ids: initialUnavailableIds ? new Set(initialUnavailableIds) : null,
    supported: availabilitySupported,
  }));
  const [checkingDatesPair, setCheckingDatesPair] = useState<string | null>(null);

  // Sync filters softly to the browser URL so links remain shareable without triggering server reloads.
  const syncUrlParams = useCallback(
    (nextFilters: DiscoveryFilterState) => {
      if (typeof window === 'undefined') return;
      const params = buildDiscoverySearchParams(nextFilters);
      const qs = params.toString();
      const basePath = mode === 'stays' ? '/stays' : window.location.pathname;
      const nextUrl = qs ? `${basePath}?${qs}` : basePath;
      window.history.replaceState(window.history.state, '', nextUrl);
    },
    [mode],
  );

  const updateFilters = useCallback(
    (
      updater:
        | Partial<DiscoveryFilterState>
        | ((prev: DiscoveryFilterState) => DiscoveryFilterState),
    ) => {
      setFilters(prev => {
        const next =
          typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        syncUrlParams(next);
        return next;
      });
    },
    [syncUrlParams],
  );

  // Meta Search event once the guest narrows to a place; debounced so typing is one event.
  useEffect(() => {
    const place = [filters.area, filters.state].filter(Boolean).join(', ');
    if (!place || (!filters.area && !initialFilters?.area)) return;
    const timer = window.setTimeout(() => trackMetaEvent('Search', { search_string: place, content_category: 'shortlet' }), 1200);
    return () => window.clearTimeout(timer);
  }, [filters.area, filters.state, initialFilters?.area]);

  const clearAllFilters = useCallback(() => {
    setFilters(DEFAULT_DISCOVERY_FILTERS);
    syncUrlParams(DEFAULT_DISCOVERY_FILTERS);
  }, [syncUrlParams]);

  const removeBadge = useCallback(
    (key: ActiveFilterBadge['key']) => {
      updateFilters(prev => {
        switch (key) {
          case 'state':
            return { ...prev, state: '' };
          case 'area':
            return { ...prev, area: '' };
          case 'side':
            return { ...prev, side: 'all' };
          case 'type':
            return { ...prev, type: '' };
          case 'minBedrooms':
            return { ...prev, minBedrooms: 0 };
          case 'minPrice':
            return { ...prev, minPriceInput: '' };
          case 'maxPrice':
            return { ...prev, maxPriceInput: '' };
          case 'guests':
            return { ...prev, guests: 1 };
          case 'dates':
            return { ...prev, checkIn: '', checkOut: '' };
          default:
            return prev;
        }
      });
    },
    [updateFilters],
  );

  const dateValidation = useMemo(
    () => validateStayDates(filters.checkIn, filters.checkOut, todayIso),
    [filters.checkIn, filters.checkOut, todayIso],
  );

  const activeDatePairKey = dateValidation.valid
    ? `${filters.checkIn}|${filters.checkOut}`
    : '';

  // State, area, and bedroom changes fetch the matching first inventory page.
  useEffect(() => {
    if (mode !== 'stays' || activeProviderQueryKey === providerQueryKey) return;
    let cancelled = false;
    void fetch('/api/public/rayprop-listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state: filters.state || 'Lagos',
        neighborhood: filters.area || undefined,
        bedrooms: filters.minBedrooms > 0 ? filters.minBedrooms : undefined,
        page: 1,
      }),
      cache: 'no-store',
    })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) {
          throw new Error(payload?.error || 'We could not load more shortlets right now.');
        }
        if (cancelled) return;
        setProviderInventory(payload.data);
        setProviderInventoryError('');
        setProviderNextPage(typeof payload.next_page === 'number' ? payload.next_page : null);
        setProviderTotal(typeof payload.total_listings === 'number' ? payload.total_listings : null);
        setProviderQueryKey(activeProviderQueryKey);
      })
      .catch(error => {
        if (cancelled) return;
        // Keep the stays already on the page (the filters still apply to them) instead of
        // emptying the list when the refresh fails.
        setProviderQueryKey(activeProviderQueryKey);
        setProviderInventoryError(error instanceof Error ? error.message : 'We could not load more shortlets right now.');
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeProviderQueryKey,
    filters.area,
    filters.minBedrooms,
    filters.state,
    mode,
    providerQueryKey,
  ]);

  // Live Supabase calendar conflict check via `get_unavailable_property_ids` RPC when valid dates change.
  useEffect(() => {
    if (!activeDatePairKey || approvedStays.length === 0) return;
    if (dateLookup.pairKey === activeDatePairKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      const db = await loadBrowserSupabase();
      if (cancelled) return;
      if (!db) {
        setDateLookup({
          pairKey: activeDatePairKey,
          ids: null,
          supported: false,
        });
        return;
      }

      setCheckingDatesPair(activeDatePairKey);
      void Promise.resolve(
        db.rpc('get_unavailable_property_ids', {
          requested_check_in: filters.checkIn,
          requested_check_out: filters.checkOut,
        }),
      )
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error) {
            setDateLookup({
              pairKey: activeDatePairKey,
              ids: null,
              supported: false,
            });
          } else {
            setDateLookup({
              pairKey: activeDatePairKey,
              ids: new Set(Array.isArray(data) ? data.map(id => String(id)) : []),
              supported: true,
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDateLookup({
              pairKey: activeDatePairKey,
              ids: null,
              supported: false,
            });
          }
        })
        .finally(() => {
          if (!cancelled) {
            setCheckingDatesPair(prev => (prev === activeDatePairKey ? null : prev));
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeDatePairKey,
    approvedStays.length,
    dateLookup.pairKey,
    filters.checkIn,
    filters.checkOut,
  ]);

  const unavailableSet =
    activeDatePairKey && dateLookup.pairKey === activeDatePairKey
      ? dateLookup.ids
      : null;
  const dateRpcSupported =
    !activeDatePairKey || dateLookup.pairKey !== activeDatePairKey
      ? availabilitySupported
      : dateLookup.supported;
  const checkingDates =
    Boolean(activeDatePairKey) && checkingDatesPair === activeDatePairKey;

  const priceValidation = useMemo(
    () => validatePriceRange(filters.minPriceInput, filters.maxPriceInput),
    [filters.minPriceInput, filters.maxPriceInput],
  );

  const filteredApproved = useMemo(
    () =>
      filterAndSortApprovedStays(approvedStays.filter(hasOwnStayPhoto), filters, {
        unavailableIds: unavailableSet,
        todayIso,
      }),
    [approvedStays, filters, todayIso, unavailableSet],
  );

  const activeBadges = useMemo(() => getActiveFilterBadges(filters), [filters]);
  // Every filter button (side, area, type, bedrooms, guests, price, dates, sort) applies to the
  // provider's stays too, using the stays already loaded, so a filter change costs no extra call.
  const filteredRayPropStays = useMemo(
    () => filterAndSortProviderStays(providerInventory.filter(hasProviderStayPhoto), filters, { todayIso }),
    [providerInventory, filters, todayIso],
  );

  const loadMoreRayProp = useCallback(async () => {
    if (providerNextPage === null || providerInventoryLoading || mode !== 'stays') return;
    setProviderLoadingMore(true);
    setProviderInventoryError('');
    try {
      const response = await fetch('/api/public/rayprop-listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: filters.state || 'Lagos',
          neighborhood: filters.area || undefined,
          bedrooms: filters.minBedrooms > 0 ? filters.minBedrooms : undefined,
          page: providerNextPage,
        }),
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) {
        throw new Error(payload?.error || 'We could not load more shortlets right now.');
      }
      setProviderInventory(previous => {
        const merged = new Map<string, RayPropListingSummary>();
        for (const stay of [...previous, ...(payload.data as RayPropListingSummary[])]) {
          const key = stay.id || stay.unique_listing_id || `${stay.title || 'stay'}|${stay.city || ''}|${stay.neighborhood || ''}`;
          merged.set(key, stay);
        }
        return [...merged.values()];
      });
      setProviderNextPage(typeof payload.next_page === 'number' ? payload.next_page : null);
      setProviderTotal(typeof payload.total_listings === 'number' ? payload.total_listings : providerTotal);
    } catch (error) {
      setProviderInventoryError(error instanceof Error ? error.message : 'We could not load more shortlets right now.');
    } finally {
      setProviderLoadingMore(false);
    }
  }, [
    filters.area,
    filters.minBedrooms,
    filters.state,
    mode,
    providerInventoryLoading,
    providerNextPage,
    providerTotal,
  ]);

  const detailQuerySuffix = useMemo(() => {
    const qp = new URLSearchParams();
    if (dateValidation.valid) {
      qp.set('checkIn', filters.checkIn);
      qp.set('checkOut', filters.checkOut);
    }
    if (filters.guests > 1) {
      qp.set('guests', String(filters.guests));
    }
    const qs = qp.toString();
    return qs ? `?${qs}` : '';
  }, [dateValidation.valid, filters.checkIn, filters.checkOut, filters.guests]);

  const fullCatalogueHref = useMemo(() => {
    const params = buildDiscoverySearchParams(filters);
    const qs = params.toString();
    return qs ? `/stays?${qs}` : '/stays';
  }, [filters]);

  function scrollNeighbourhoodRail(direction: -1 | 1) {
    const node = railRef.current;
    if (!node) return;
    node.scrollBy({ left: direction * 280, behavior: 'smooth' });
  }

  return (
    <div className="hm-discovery" style={{ display: 'grid', gap: 48 }}>
      {/* Search strip: dates, guests and quick filters, directly under the band (design: Stays). */}
      {mode !== 'homepage' && (
        <section className="hm-stays-strip" aria-label="Search and filter stays" data-open={searchOpen ? 'true' : undefined}>
          <div className="vs-row">
          <button type="button" className="hm-strip-summary" aria-expanded={searchOpen} onClick={() => setSearchOpen(true)}>
            <span className="hm-strip-summary-text">
              <b>{filters.area || 'Anywhere in Lagos'}</b>
              <span>
                {filters.checkIn && filters.checkOut ? `${filters.checkIn} → ${filters.checkOut}` : 'Add dates'} · {filters.guests || 1} {(filters.guests || 1) === 1 ? 'guest' : 'guests'}
              </span>
            </span>
            <span className="hm-strip-summary-icon" aria-hidden="true">
              <Search size={18} />
            </span>
          </button>
          <VoiceSearch variant="icon" className="vs-beside" />
          </div>
          <div className="hm-search hm-strip-search">
            <div className="hm-search-field hm-pin-search-field">
              <span>Destination</span>
              <SearchCard theme="light" corner={16} rows={4} value={filters.area} onChange={area => updateFilters({ area, side: 'all' })} suggestions={DISCOVERY_NEIGHBOURHOODS.map(item => item.name)} placeholder="Search Lagos areas" />
            </div>
            <div className="hm-search-dates-guests">
              <div className="hm-search-range"><DateRangeField start={filters.checkIn} end={filters.checkOut} minDate={todayIso} onChange={(checkIn,checkOut) => updateFilters({ checkIn, checkOut })} /></div>
              <div className="hm-search-field"><span className="hm-field-label">Guests</span><ClothSelect value={filters.guests || 1} onChange={value => updateFilters({ guests: Number(value) || 1 })} options={[1,2,3,4,5,6,7,8,9,10,12,15,20]} /></div>
            </div>
            <a
              href="#places-worth-staying-in"
              className="hm-btn hm-btn-primary"
              onClick={() => setSearchOpen(false)}
            >
              Find my shortlet
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>

          {/* Phones and tablets: Lagos area tiles replace the corridor buttons. */}
          <div className="hm-only-compact hm-strip-area-rail">
            <HomeAreaRail selected={filters.area} onSelect={area => updateFilters({ area, side: 'all' })} />
          </div>

          <div className="hm-filter-toolbar hm-strip-filters">
            {mode === 'stays' && rayPropStates.length > 0 && (
              <label className="hm-chip hm-chip-select hm-only-wide" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span className="hm-sr-only">Filter by state</span>
                <select aria-label="Filter by state" value={filters.state} onChange={e => updateFilters({ state: e.target.value, area: '', side: 'all' })}>
                  <option value="">All states</option>
                  {rayPropStates.map(item => <option key={item.name} value={item.name}>{item.name} ({item.listing_count})</option>)}
                </select>
              </label>
            )}
            <ChipRow label="Lagos corridor" className="hm-chip-row-scroll">
              {(
                [
                  { id: 'all', label: 'All Lagos' },
                  { id: 'island', label: 'Island & Lekki' },
                  { id: 'mainland', label: 'Mainland' },
                ] as const
              ).map(tab => (
                <Chip key={tab.id} className="hm-only-wide" pressed={filters.side === tab.id && !filters.area} onClick={() => updateFilters({ side: tab.id, area: '' })}>
                  {tab.label}
                </Chip>
              ))}
              <label className="hm-chip hm-chip-select hm-only-wide">
                <span className="hm-sr-only">Property type</span>
                <select value={filters.type} onChange={e => updateFilters({ type: e.target.value })}>
                  {ACCOMMODATION_TYPE_OPTIONS.map(opt => (
                    <option key={opt.value || 'any'} value={opt.value}>
                      {opt.value ? opt.label : 'Property type'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="hm-chip hm-chip-select hm-only-wide">
                <span className="hm-sr-only">Bedrooms</span>
                <select value={filters.minBedrooms} onChange={e => updateFilters({ minBedrooms: Number(e.target.value) || 0 })}>
                  {BEDROOM_FILTER_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.value ? opt.label : 'Bedrooms'}
                    </option>
                  ))}
                </select>
              </label>
              <span
                className="hm-price-pop hm-only-wide"
                onKeyDown={event => {
                  if (event.key === 'Escape' && priceOpen) {
                    setPriceOpen(false);
                    (event.currentTarget.querySelector('button') as HTMLButtonElement | null)?.focus();
                  }
                }}
                onBlur={event => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPriceOpen(false);
                }}
              >
                <Chip pressed={priceOpen || Boolean(filters.minPriceInput || filters.maxPriceInput)} onClick={() => setPriceOpen(open => !open)} aria-expanded={priceOpen}>
                  Price range
                </Chip>
                {priceOpen && (
                  <span className="hm-price-panel">
                    <span className="hm-meta" style={{ gridColumn: '1 / -1' }}>Price range per night in naira (₦). Cards may show your own currency.</span>
                    <label className="hm-field">
                      <span className="hm-field-label">Min ₦ / night</span>
                      <input type="text" inputMode="numeric" value={filters.minPriceInput} onChange={e => updateFilters({ minPriceInput: sanitisePrice(e.target.value) })} placeholder="No min" className="hm-input" aria-invalid={!priceValidation.valid || undefined} />
                    </label>
                    <label className="hm-field">
                      <span className="hm-field-label">Max ₦ / night</span>
                      <input type="text" inputMode="numeric" value={filters.maxPriceInput} onChange={e => updateFilters({ maxPriceInput: sanitisePrice(e.target.value) })} placeholder="No max" className="hm-input" aria-invalid={!priceValidation.valid || undefined} />
                    </label>
                  </span>
                )}
              </span>
            </ChipRow>

            <div className="hm-filter-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Chip className="hm-only-compact" onClick={() => setDrawerOpen(true)}>
                <SlidersHorizontal size={14} aria-hidden="true" />
                Filters{activeBadges.length > 0 ? ` (${activeBadges.length})` : ''}
              </Chip>
              <label className="hm-sort">
                Sort
                <select aria-label="Sort properties" value={filters.sort} onChange={e => updateFilters({ sort: e.target.value as DiscoverySortKey })} className="hm-input">
                  {DISCOVERY_SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </section>
      )}

      {/* Results: filters, live summary and the stay grid. */}
      <section className="hm-discovery-results" id="places-worth-staying-in" aria-labelledby="discovery-results-heading" style={{ display: 'grid', gap: 22, scrollMarginTop: 96 }}>
        <SectionHeader
          id="discovery-results-heading"
          label={mode === 'homepage' ? 'Lagos shortlets' : `${filteredApproved.length + filteredRayPropStays.length} ${filteredApproved.length + filteredRayPropStays.length === 1 ? 'shortlet' : 'shortlets'}${filters.area ? ` · ${filters.area}` : ' · Lagos'}`}
          title="Real places,"
          accent="live listings."
          aside={
            mode === 'homepage' ? (
              <Button href={fullCatalogueHref} variant="ghost" size="sm" arrow>
                View all stays
              </Button>
            ) : undefined
          }
        />

        <div className="hm-results-notes" style={{ display: 'grid', gap: 12 }}>
          {!priceValidation.valid && priceValidation.error && (
            <p role="alert" className="hm-notice hm-notice-bad" style={{ margin: 0 }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{priceValidation.error}</span>
            </p>
          )}

          {dateValidation.hasAnyDate && !dateValidation.valid && dateValidation.error && (
            <p role="status" className="hm-notice hm-notice-warn" style={{ margin: 0 }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>{dateValidation.error}</span>
            </p>
          )}

          {dateValidation.valid && !dateRpcSupported && (
            <p className="hm-notice" style={{ margin: 0 }}>
              Dates ({filters.checkIn} → {filters.checkOut}) are confirmed by the host on request.
            </p>
          )}

          {activeBadges.length > 0 && (
            <>
              <div className="hm-chip-row">
                <span className="hm-field-label">Active filters</span>
                {activeBadges.map(badge => (
                  <Chip key={badge.key} onClick={() => removeBadge(badge.key)} aria-label={`Remove filter ${badge.label}`}>
                    {badge.label}
                    <X size={14} aria-hidden="true" />
                  </Chip>
                ))}
                <Button variant="quiet" size="sm" onClick={clearAllFilters}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Clear filters
                </Button>
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <p aria-live="polite" className="hm-sr-only">
            {queryError
              ? 'Marketplace temporarily unavailable'
              : approvedStays.length === 0
                ? 'No shortlets published yet'
                : `${filteredApproved.length + filteredRayPropStays.length} ${filteredApproved.length + filteredRayPropStays.length === 1 ? 'shortlet' : 'shortlets'} available`}
            {filters.area ? ` · ${filters.area}` : ''}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {checkingDates && (
              <span role="status" className="hm-meta" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                Checking dates…
              </span>
            )}
          </div>
        </div>

        {queryError ? (
          <Card role="alert" style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: 40, textAlign: 'center' }}>
            <span className="hm-status hm-status-bad">Connection problem</span>
            <h3 className="hm-h3">Could not load live stays.</h3>
            <p className="hm-body">Please refresh or contact hello@hamlet.rest.</p>
            <div className="hm-chip-row" style={{ justifyContent: 'center' }}>
              <Button onClick={() => router.refresh()}>Retry</Button>
              <Button href="/lagos" variant="ghost">
                Lagos guide
              </Button>
            </div>
          </Card>
        ) : approvedStays.length === 0 && filteredRayPropStays.length === 0 ? (
          <Card style={{ display: 'grid', gap: 22, padding: 'clamp(20px, 4vw, 40px)' }}>
            <div style={{ display: 'grid', justifyItems: 'center', gap: 12, textAlign: 'center' }}>
              <span className="hm-status hm-status-info">New listings</span>
              <h3 className="hm-h3" style={{ fontSize: 26 }}>
                {filters.area ? `No shortlets are currently listed in ${filters.area}.` : 'New Lagos shortlets are being added.'}
              </h3>
              {activeBadges.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Clear filters
                </Button>
              )}
            </div>
            <GuestInterestPanel preferredArea={filters.area} preferredType={filters.type} />
            <p className="hm-meta" style={{ textAlign: 'center' }}>
              Own or manage a shortlet in Lagos?{' '}
              <Link href="/partners/apply" className="hm-link" style={{ fontSize: 13 }}>
                Apply to list on HAMLET
              </Link>
            </p>
          </Card>
        ) : filteredApproved.length === 0 && filteredRayPropStays.length === 0 ? (
          <Card style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: 'clamp(24px, 5vw, 48px)', textAlign: 'center' }}>
            <h3 className="hm-h3" style={{ fontSize: 26 }}>
              No shortlets match these filters.
            </h3>
            <p className="hm-body" style={{ maxWidth: 520 }}>
              {!priceValidation.valid && priceValidation.error ? priceValidation.error : 'Clear filters or broaden your search.'}
            </p>
            <div className="hm-chip-row" style={{ justifyContent: 'center' }}>
              <Button onClick={clearAllFilters}>
                <RotateCcw size={16} aria-hidden="true" />
                Clear filters
              </Button>
              <Button href="/lagos" variant="ghost">
                Lagos guide
              </Button>
            </div>
          </Card>
        ) : (
          <StayGrid>
            {Array.from({ length: Math.max(filteredApproved.length, filteredRayPropStays.length) }, (_, index) => [
              filteredApproved[index] ? (
                <StayResultCard key={filteredApproved[index].id} stay={filteredApproved[index]} querySuffix={detailQuerySuffix} index={index * 2} />
              ) : null,
              filteredRayPropStays[index] ? (
                <RayPropStayCard key={filteredRayPropStays[index].id || filteredRayPropStays[index].unique_listing_id || `rayprop-${index}`} stay={filteredRayPropStays[index]} areaFilter={filters.area} bedroomFilter={filters.minBedrooms} tripParams={detailQuerySuffix} />
              ) : null,
            ]).flat().filter(Boolean)}
          </StayGrid>
        )}
        {providerInventoryError && (
          <p className="hm-meta" role="status" aria-live="polite">{providerInventoryError}</p>
        )}
        {providerNextPage !== null && (
          <div style={{ display: 'grid', justifyItems: 'center', gap: 8, paddingTop: 12 }}>
            {providerTotal !== null && (
              <p className="hm-meta" aria-live="polite">
                {filteredRayPropStays.length === providerInventory.length
                  ? `Showing ${providerInventory.length.toLocaleString('en-NG')} of ${providerTotal.toLocaleString('en-NG')} available stays`
                  : `Showing ${filteredRayPropStays.length.toLocaleString('en-NG')} matching stays from the ${providerInventory.length.toLocaleString('en-NG')} loaded (${providerTotal.toLocaleString('en-NG')} available). Show more to search further.`}
              </p>
            )}
            <Button onClick={() => void loadMoreRayProp()} disabled={providerInventoryLoading}>
              {providerInventoryLoading ? (
                <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading shortlets…</>
              ) : 'Show more shortlets'}
            </Button>
          </div>
        )}
      </section>

      {/* Mobile / tablet filter drawer */}
      {/* Neighbourhood rail: image toggles that filter the results below. */}
      <section className="hm-discovery-rail" aria-labelledby="neighbourhood-rail-heading" style={{ display: 'grid', gap: 18 }}>
        <SectionHeader
          id="neighbourhood-rail-heading"
          label="Island & Lagos Mainland corridors"
          title="Explore Lagos"
          accent="neighbourhoods."
          aside={
            <div className="hm-rail-controls">
              <button type="button" className="hm-arrow" onClick={() => scrollNeighbourhoodRail(-1)} aria-label="Scroll neighbourhoods left">
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <button type="button" className="hm-arrow" onClick={() => scrollNeighbourhoodRail(1)} aria-label="Scroll neighbourhoods right">
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          }
          className="hm-section-head-tight"
        />

        <div ref={railRef} role="region" aria-label="Lagos neighbourhoods" className="hm-rail">
          <button
            type="button"
            aria-pressed={!filters.area && filters.side === 'all'}
            onClick={() => updateFilters({ area: '', side: 'all' })}
            className="hm-rail-item hm-rail-item-all"
          >
            <span className="hm-rail-item-text">
              <small>Every corridor</small>
              <b>All Lagos</b>
              <span>Island &amp; Mainland</span>
            </span>
          </button>

          {DISCOVERY_NEIGHBOURHOODS.map(hood => {
            const selected = filters.area.trim().toLowerCase() === hood.name.toLowerCase();
            return (
              <button
                key={hood.name}
                type="button"
                aria-pressed={selected}
                onClick={() => updateFilters({ area: selected ? '' : hood.name, side: 'all' })}
                className="hm-rail-item"
              >
                <img src={hood.image} alt={hood.alt} loading="lazy" decoding="async" />
                <span className="hm-rail-item-text">
                  <small>Lagos {hood.corridor}</small>
                  <b>{hood.name}</b>
                  <span>{hood.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <FocusedDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Filter Lagos shortlets">
        <div style={{ display: 'grid', gap: 16 }}>
          <label className="hm-field">
            <span className="hm-field-label">State</span>
            <select value={filters.state} onChange={e => updateFilters({ state: e.target.value, area: '', side: 'all' })} className="hm-input">
              <option value="">All states</option>
              {rayPropStates.map(item => <option key={item.name} value={item.name}>{item.name} ({item.listing_count})</option>)}
            </select>
          </label>
          <label className="hm-field">
            <span className="hm-field-label">Lagos neighbourhood</span>
            <select value={filters.area} onChange={e => updateFilters({ area: e.target.value, side: 'all' })} className="hm-input">
              <AreaOptions />
            </select>
          </label>

          <label className="hm-field">
            <span className="hm-field-label">Accommodation type</span>
            <select value={filters.type} onChange={e => updateFilters({ type: e.target.value })} className="hm-input">
              {ACCOMMODATION_TYPE_OPTIONS.map(opt => (
                <option key={opt.value || 'any'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <StepperCounter label="Minimum bedrooms" value={filters.minBedrooms} min={0} max={6} zeroLabel="Any" onChange={v => updateFilters({ minBedrooms: v })} />
          <StepperCounter label="Guests" value={filters.guests} min={1} max={16} onChange={v => updateFilters({ guests: v })} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="hm-field">
              <span className="hm-field-label">Min price (₦ / night)</span>
              <input type="text" inputMode="numeric" value={filters.minPriceInput} onChange={e => updateFilters({ minPriceInput: sanitisePrice(e.target.value) })} placeholder="No min" className="hm-input" />
            </label>
            <label className="hm-field">
              <span className="hm-field-label">Max price (₦ / night)</span>
              <input type="text" inputMode="numeric" value={filters.maxPriceInput} onChange={e => updateFilters({ maxPriceInput: sanitisePrice(e.target.value) })} placeholder="No max" className="hm-input" />
            </label>
          </div>

          {!priceValidation.valid && priceValidation.error && (
            <p role="alert" className="hm-field-error" style={{ margin: 0 }}>
              {priceValidation.error}
            </p>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="hm-field">
              <span className="hm-field-label">Check-in</span>
              <span className="hm-date-wrap" data-empty={filters.checkIn ? 'false' : 'true'}>
                <input type="date" min={todayIso} value={filters.checkIn} onChange={e => updateFilters({ checkIn: e.target.value })} className="hm-input" />
                <span className="hm-date-ph" aria-hidden="true">Add date</span>
              </span>
            </label>
            <label className="hm-field">
              <span className="hm-field-label">Check-out</span>
              <span className="hm-date-wrap" data-empty={filters.checkOut ? 'false' : 'true'}>
                <input type="date" min={filters.checkIn || todayIso} value={filters.checkOut} onChange={e => updateFilters({ checkOut: e.target.value })} className="hm-input" />
                <span className="hm-date-ph" aria-hidden="true">Add date</span>
              </span>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, paddingTop: 8 }}>
            <Button variant="ghost" block onClick={clearAllFilters}>
              Clear filters
            </Button>
            <Button block onClick={() => setDrawerOpen(false)}>
              Show results
            </Button>
          </div>
        </div>
      </FocusedDrawer>
    </div>
  );
}

export function RayPropStayCard({ stay, areaFilter = '', bedroomFilter = 0, tripParams = '', priority = false }: { stay: RayPropListingSummary; areaFilter?: string; bedroomFilter?: number; tripParams?: string; priority?: boolean }) {
  const { broken, photoRef, onPhotoError } = useHideBrokenPhoto();
  const image = stay.listing_images?.find(item => item.is_primary)?.image_url || stay.listing_images?.[0]?.image_url || '';
  const providerBaseNightlyNgn = typeof stay.price_per_night === 'number' && stay.price_per_night > 0
    ? stay.price_per_night / 100
    : null;
  const guestNightlyNgn = providerBaseNightlyNgn !== null
    ? Math.round(providerBaseNightlyNgn * (1 + HAMLET_DOMESTIC_MARKUP_RATE))
    : null;
  const location = (stay.neighborhood || stay.city || 'Lagos').trim();
  const listingId = stay.id || stay.unique_listing_id || '';
  const detailParams = new URLSearchParams();
  if (areaFilter) detailParams.set('area', areaFilter);
  if (bedroomFilter > 0) detailParams.set('bedrooms', String(bedroomFilter));
  if (stay.state) detailParams.set('state', stay.state);
  if (stay.city) detailParams.set('city', stay.city);
  new URLSearchParams(tripParams.replace(/^\\?/, '')).forEach((value, key) => detailParams.set(key, value));
  const detailHref = listingId
    ? `/stays/${encodeURIComponent(listingId)}${detailParams.size ? `?${detailParams.toString()}` : ''}`
    : '/stays';


  const facts = [
    typeof stay.bedrooms === 'number' && stay.bedrooms > 0 ? { label: `Bed: ${stay.bedrooms}`, icon: BedDouble } : null,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? { label: `Baths: ${stay.bathrooms}`, icon: Bath } : null,
    typeof stay.max_guests === 'number' && stay.max_guests > 0 ? { label: `Guests: ${stay.max_guests}`, icon: Users } : null,
  ].filter((item): item is {label:string;icon:typeof BedDouble} => item !== null);

  // A photo that fails to load hides the whole card.
  if (broken) return null;

  return (
    <article className="pin-property-card" data-hamlet-reveal>
      <Link href={detailHref} className="pin-property-card-link" aria-label={`View ${stay.title || 'shortlet apartment'} in ${location || 'Nigeria'}`}>
        <div className="pin-property-media">
          {image ? (
            <img ref={photoRef} onError={onPhotoError} className="pin-property-cover" {...optimizedImageProps(image)} alt={`${stay.title || 'Shortlet apartment'} in ${location || 'Nigeria'}`} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
          ) : (
            <span className="pin-property-empty">Property photo coming soon</span>
          )}
          
          <div className="pin-property-overlay">
            <div className="pin-property-title-price">
              <div className="pin-property-heading">
                <h3>{stay.title || 'Shortlet apartment'}</h3>
                <p className="pin-property-address">{location || 'Lagos'}</p>
              </div>
              <span className="pin-property-price">{guestNightlyNgn !== null ? <StayNightlyPrice guestNightlyNgn={guestNightlyNgn} compact /> : 'Price on request'}</span>
            </div>
            <div className="pin-property-divider" />
            <div className="pin-property-facts">
              {facts.map(({label,icon:Icon}) => <span key={label}><Icon size={15} strokeWidth={1.7}/>{label}</span>)}
            </div>
          </div>
        </div>
      </Link>
      {listingId ? <PartnerSharePropertyButton propertyId={`rayprop:${listingId}`} /> : null}
    </article>
  );
}

function sanitisePrice(value: string) {
  return value.replace(/[^\d]/g, '').slice(0, 10);
}

function AreaOptions() {
  return (
    <>
      <option value="">Any Lagos area</option>
      <optgroup label="Lagos Mainland">
        <option value="Lagos Mainland">All Lagos Mainland</option>
        {MAINLAND_AREAS.map(a => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </optgroup>
      <optgroup label="Lagos Island & Lekki">
        {ISLAND_AND_LEKKI_AREAS.map(a => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </optgroup>
    </>
  );
}

/** One stay in the results grid, built on the kit StayCard with the listing's real photo, trust badge and all-in price. */
function StayResultCard({ stay, querySuffix }: { stay: PublicStayRecord; querySuffix: string; index: number }) {
  return <PinPropertyCard stay={stay} querySuffix={querySuffix} />;
}
