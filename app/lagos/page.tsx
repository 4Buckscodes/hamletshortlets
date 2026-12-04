import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, ArrowUpRight, Building2 } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildLagosNeighbourhoodGuideSchema,
  buildPublicPageMetadata,
} from '@/lib/structured-data';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { getPublicSupabase } from '@/lib/supabase-public';
import { isMainlandArea } from '@/lib/areas';
import { getRayPropPublicListings } from '@/lib/rayprop-public';
import { RayPropStayCard, type RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';

export const revalidate = 300;

/** Live count of verified stays per area, so the guide never sends guests to empty results. */
async function loadAreaCounts(partnerListings: RayPropListingSummary[]): Promise<Record<string, number>> {
  const db = getPublicSupabase();
  const { data } = db ? await db.from('public_properties').select('area').eq('status', 'approved') : { data: [] };
  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as Array<{ area?: string | null }>) {
    const key = (row.area || '').trim();
    if (!key) continue;
    counts[key.toLowerCase()] = (counts[key.toLowerCase()] || 0) + 1;
    if (isMainlandArea(key)) counts['lagos mainland'] = (counts['lagos mainland'] || 0) + 1;
  }
  for (const listing of partnerListings) {
    const key = (listing.neighborhood || '').trim().toLowerCase();
    if (key) counts[key] = (counts[key] || 0) + 1;
    if (listing.state?.trim()) {
      const stateKey = listing.state.trim().toLowerCase();
      counts[stateKey] = (counts[stateKey] || 0) + 1;
    }
  }
  return counts;
}

function stayCount(href: string, counts: Record<string, number>) {
  const area = new URLSearchParams(href.split('?')[1] || '').get('area');
  if (area) return counts[area.toLowerCase()] || 0;
  const slug = href.split('?')[0].split('/').filter(Boolean).at(-1) || '';
  const guideAreas: Record<string, string[]> = {
    yaba: ['yaba'],
    surulere: ['surulere'],
    shomolu: ['shomolu', 'gbagada', 'ilupeju'],
    ikeja: ['ikeja gra', 'maryland', 'ogudu', 'magodo'],
    'victoria-island': ['victoria island'],
    ikoyi: ['ikoyi', 'banana island'],
    lekki: ['lekki phase 1', 'oniru', 'ikate'],
    ajah: ['ajah'],
  };
  return (guideAreas[slug] || []).reduce((total, key) => total + (counts[key] || 0), 0);
}

function countLabel(count: number) {
  return count > 0 ? `${count} ${count === 1 ? 'listing' : 'listings'} available` : 'No current listings · see the corridor';
}

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Shortlets in Lagos: Island and Mainland Guide',
  description:
    'Shortlets across Lagos Island (Victoria Island, Ikoyi, Lekki, Ajah) and Lagos Mainland (Yaba, Surulere, Gbagada, Ikeja GRA). Verified listings on HAMLET.REST.',
  pathname: '/lagos',
});

const MAINLAND_GUIDES = [
  {
    name: 'Yaba & Environs',
    subareas: 'Sabo · Alagomeji · Akoka · Ebute Metta',
    body: 'Tech hubs, campuses, and fast Third Mainland Bridge access to Lagos Island.',
    href: '/lagos/yaba',
    img: '/images/prop/studio-1.jpg',
  },
  {
    name: 'Surulere & Environs',
    subareas: 'Bode Thomas · Adeniran Ogunsanya · Eric Moore',
    body: 'Tree-lined avenues, creative studios, and central Mainland–Island links.',
    href: '/lagos/surulere',
    img: '/images/prop/bed-1.jpg',
  },
  {
    name: 'Shomolu & Environs',
    subareas: 'Palmgrove · Onipanu · Gbagada · Ilupeju',
    body: 'Central Ikorodu Road and Gbagada expressway access across Lagos.',
    href: '/lagos/shomolu',
    img: '/images/prop/kitchen-1.jpg',
  },
  {
    name: 'Ikeja & Northern Mainland',
    subareas: 'Ikeja GRA · Maryland · Ogudu · Magodo',
    body: 'Convenient to Murtala Muhammed Airport, corporate offices, and gated GRAs.',
    href: '/lagos/ikeja',
    img: '/images/prop/duplex.jpg',
  },
] as const;

const ISLAND_GUIDES = [
  {
    name: 'Victoria Island',
    subareas: 'Adeola Odeku · Ahmadu Bello · Saka Tinubu',
    body: 'Business districts, conferences, embassies, and city dining.',
    href: '/lagos/victoria-island',
    img: '/images/prop/living-1.jpg',
  },
  {
    name: 'Ikoyi & Banana Island',
    subareas: 'Old Ikoyi · Awolowo Road · Banana Island',
    body: 'Quiet residential apartments and penthouses with controlled estate access.',
    href: '/lagos/ikoyi',
    img: '/images/prop/penthouse.jpg',
  },
  {
    name: 'Lekki Phase 1 & Oniru',
    subareas: 'Admiralty Way · Freedom Way · Oniru',
    body: 'Serviced apartments near dining, retail, and waterfront venues.',
    href: '/lagos/lekki',
    img: '/images/prop/pool-1.jpg',
  },
  {
    name: 'Ajah Corridor',
    subareas: 'Chevron · Orchid Road · Sangotedo',
    body: 'Spacious duplexes and apartments suited for family and extended stays.',
    href: '/lagos/ajah',
    img: '/images/prop/exterior-1.jpg',
  },
] as const;

const MAINLAND_CHIPS = [
  { label: 'All Lagos Mainland', href: '/stays?area=Lagos+Mainland' },
  { label: 'Yaba', href: '/stays?area=Yaba' },
  { label: 'Shomolu', href: '/stays?area=Shomolu' },
  { label: 'Surulere', href: '/stays?area=Surulere' },
  { label: 'Gbagada', href: '/stays?area=Gbagada' },
  { label: 'Maryland', href: '/stays?area=Maryland' },
  { label: 'Ilupeju', href: '/stays?area=Ilupeju' },
  { label: 'Ebute Metta', href: '/stays?area=Ebute+Metta' },
  { label: 'Ogudu', href: '/stays?area=Ogudu' },
  { label: 'Magodo', href: '/stays?area=Magodo' },
  { label: 'Ikeja GRA', href: '/stays?area=Ikeja+GRA' },
] as const;

export default async function LagosGuidePage() {
  const partnerListings = await getRayPropPublicListings({ city: 'Lagos' });
  const counts = await loadAreaCounts(partnerListings);
  const schema = buildLagosNeighbourhoodGuideSchema([
    ...MAINLAND_GUIDES,
    ...ISLAND_GUIDES,
  ]);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-lagos-guide-jsonld" data={schema} />

      <main className="hm-main hm-content" style={{ flex: 1 }}>
        {/* Full-bleed Lagos Hero */}
        <section className="hm-band hm-band-arrive hm-content-hero hm-content-hero-photo">
          <img src="/images/lagos-hero.jpg" alt="Lagos cityscape" className="hm-content-hero-img" />
          <span className="hm-content-hero-shade" aria-hidden="true" />
          <div className="hm-shell hm-band-inner" style={{ position: 'relative' }}>
            <p className="hm-label">Lagos area guide</p>
            <h1 className="hm-display hm-content-title">
              Lagos Mainland &amp;{' '}
              <em>Lagos Island.</em>
            </h1>
            <div className="hm-band-actions">
              <Link href="/stays?area=Lagos+Mainland" className="hm-btn hm-btn-lime">
                Lagos Mainland <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                href="/stays?side=island"
                className="hm-btn hm-btn-ghost"
              >
                Lagos Island
              </Link>
            </div>
          </div>
        </section>

        {partnerListings.length > 0 ? (
          <section className="hm-shell hm-section-tight" aria-labelledby="lagos-partner-listings">
            <div className="hp-head"><div><p className="hp-note">Additional partner inventory</p><h2 className="hp-h2" id="lagos-partner-listings">More places to stay across Lagos.</h2></div><Link className="hm-link" href="/stays">Explore all stays</Link></div>
            <p className="hm-body">These are partner-supplied listings from the current sandbox catalogue. They are shown separately from HAMLET-managed properties.</p>
            <div className="hp-stays">{partnerListings.map((stay, index) => <RayPropStayCard key={stay.id || stay.unique_listing_id || `partner-${index}`} stay={stay} />)}</div>
          </section>
        ) : null}

        {/* Lagos Mainland & Environs */}
        <section data-hamlet-reveal className="border-b border-ink-100 bg-paper py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Lagos Mainland</p>
                <h2 className="mt-1 font-display text-3xl font-bold text-ink-900 sm:text-4xl">
                  Lagos Mainland &amp; environs
                </h2>
              </div>
              <Link
                href="/stays?area=Lagos+Mainland"
                className="btn-outline !min-h-[44px] !rounded-full !px-5 !py-2 text-sm"
              >
                Browse Mainland <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {MAINLAND_CHIPS.filter(chip => chip.label.startsWith('All') || stayCount(chip.href, counts) > 0).map(chip => (
                <Link
                  key={chip.label}
                  href={chip.href}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-ink-200 bg-white px-4 py-1.5 text-sm font-bold text-ink-700 transition hover:border-ink-900 hover:bg-ink-900 hover:text-white"
                >
                  {chip.label}
                </Link>
              ))}
            </div>

            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {MAINLAND_GUIDES.map(item => (
                <Link
                  key={item.name}
                  href={stayCount(item.href, counts) > 0 ? item.href : '/stays?area=Lagos+Mainland'}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white transition duration-300 hover:-translate-y-1 hover:border-ink-300"
                >
                  <div className="relative h-44 overflow-hidden bg-clay">
                    <img
                      src={item.img}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover opacity-100 transition duration-700 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-950/75 to-transparent" />
                    <span className="absolute left-3 top-3 rounded-full bg-ink-950/75 px-2.5 py-0.5 text-[11px] font-extrabold text-brass-300 backdrop-blur-md">
                      Mainland
                    </span>
                    <h3 className="absolute bottom-2.5 left-3.5 right-3.5 font-display text-xl font-bold text-white">
                      {item.name}
                    </h3>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[11px] font-bold text-brass-700">{item.subareas}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-600">{item.body}</p>
                    </div>
                    <span className="mt-4 inline-flex items-center justify-between border-t border-ink-100 pt-3 text-xs font-extrabold text-ink-900">
                      <span>{countLabel(stayCount(item.href, counts))}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-400 transition group-hover:text-ink-900" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Lagos Island & Lekki Corridor */}
        <section data-hamlet-reveal className="border-b border-ink-100 bg-clay/45 py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Lagos Island &amp; Lekki</p>
                <h2 className="mt-1 font-display text-3xl font-bold text-ink-900 sm:text-4xl">
                  Lagos Island &amp; Lekki corridor
                </h2>
              </div>
              <Link
                href="/stays?side=island"
                className="btn-outline !min-h-[44px] !rounded-full !px-5 !py-2 text-sm"
              >
                Browse Island <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </div>

            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ISLAND_GUIDES.map(item => (
                <Link
                  key={item.name}
                  href={stayCount(item.href, counts) > 0 ? item.href : '/stays?side=island'}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white transition duration-300 hover:-translate-y-1 hover:border-ink-300"
                >
                  <div className="relative h-44 overflow-hidden bg-clay">
                    <img
                      src={item.img}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover opacity-100 transition duration-700 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-950/75 to-transparent" />
                    <span className="absolute left-3 top-3 rounded-full bg-ink-950/75 px-2.5 py-0.5 text-[11px] font-extrabold text-brass-300 backdrop-blur-md">
                      Island
                    </span>
                    <h3 className="absolute bottom-2.5 left-3.5 right-3.5 font-display text-xl font-bold text-white">
                      {item.name}
                    </h3>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[11px] font-bold text-brass-700">{item.subareas}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-600">{item.body}</p>
                    </div>
                    <span className="mt-4 inline-flex items-center justify-between border-t border-ink-100 pt-3 text-xs font-extrabold text-ink-900">
                      <span>{countLabel(stayCount(item.href, counts))}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-400 transition group-hover:text-ink-900" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Partner CTA */}
        <section data-hamlet-reveal className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
          <div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-ink-950 px-6 py-8 text-paper sm:flex-row sm:items-center sm:px-10">
            <div>
              <p className="eyebrow-light">Partner across Lagos</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                Have a verified stay in Mainland or Island Lagos?
              </h2>
            </div>
            <Link href="/partners/apply" className="hm-btn hm-btn-lime">
              <Building2 className="h-4 w-4 shrink-0" /> Apply as a partner
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
