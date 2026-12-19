import '@/components/ui/hamlet-content.css';
import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/seo/JsonLd';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import type { RayPropListingSummary } from '@/components/site/DiscoveryMarketplace';
import { AreaStayList } from '@/components/site/AreaStayList';
import { getRayPropAreaListings } from '@/lib/rayprop-public';
import { getPublicSupabase } from '@/lib/supabase-public';
import { stayPath } from '@/lib/stayRoutes';
import {
  PUBLIC_VIEW_SELECT,
  toPublicStayRecord,
  type PublicStayRecord,
} from '@/lib/next-supabase';
import {
  LAGOS_AREA_GUIDES,
  getLagosAreaGuide,
  stayMatchesAreaGuide,
  type LagosAreaGuide,
} from '@/lib/lagosAreaGuides';
import {
  buildInformationalPageSchema,
  buildNextCanonicalUrl,
  buildPublicPageMetadata,
  HAMLET_CANONICAL_ORIGIN,
} from '@/lib/structured-data';

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return LAGOS_AREA_GUIDES.map(guide => ({ area: guide.slug }));
}

const loadAreaStays = cache(async (slug: string): Promise<PublicStayRecord[]> => {
  const guide = getLagosAreaGuide(slug);
  const db = getPublicSupabase();
  if (!guide || !db) return [];
  const { data, error } = await db
    .from('public_properties')
    .select(PUBLIC_VIEW_SELECT)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return [];
  return (data ?? [])
    .map(row => toPublicStayRecord(row as Record<string, unknown>))
    .filter(stay => stayMatchesAreaGuide(stay, guide));
});

/** Only what a card shows travels to the browser, so a long list stays light. */
function toCardListing(stay: RayPropListingSummary): RayPropListingSummary {
  return {
    id: stay.id,
    unique_listing_id: stay.unique_listing_id,
    title: stay.title,
    city: stay.city,
    state: stay.state,
    neighborhood: stay.neighborhood,
    property_category: stay.property_category,
    bedrooms: stay.bedrooms,
    bathrooms: stay.bathrooms,
    max_guests: stay.max_guests,
    price_per_night: stay.price_per_night,
    currency: stay.currency,
    listing_images: stay.listing_images?.slice(0, 3),
  };
}

const loadPartnerStays = cache(async (slug: string) => {
  const guide = getLagosAreaGuide(slug);
  return guide ? (await getRayPropAreaListings(guide.partnerCities)).map(toCardListing) : [];
});

/** Search results cut descriptions near 160 characters, so end on a whole word before that. */
function searchDescription(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
}

export async function generateMetadata({ params }: { params: Promise<{ area: string }> }): Promise<Metadata> {
  const { area } = await params;
  const guide = getLagosAreaGuide(area);
  if (!guide) return { title: 'Area not found', robots: { index: false, follow: false } };
  const meta = buildPublicPageMetadata({
    title: `Shortlets in ${guide.name}, Lagos`,
    description: searchDescription(`Shortlets in ${guide.name}, Lagos (${guide.subareas.replaceAll(' · ', ', ')}). ${guide.visitorFit} Browse stays and check the exact location before requesting.`),
    pathname: `/lagos/${guide.slug}`,
  });
  // Area guides carry their own editorial copy and are listed in the sitemap, so they stay indexable
  // even while an area has no live listings.
  return meta;
}

function AreaSchema(guide: LagosAreaGuide, stays: PublicStayRecord[]) {
  const pathname = `/lagos/${guide.slug}`;
  const base = buildInformationalPageSchema({
    title: `Shortlets in ${guide.name}, Lagos`,
    description: guide.summary,
    pathname,
    breadcrumbName: guide.name,
    parentBreadcrumbs: [{ name: 'Lagos area guide', path: '/lagos' }],
  }) as { '@graph': Record<string, unknown>[] } & Record<string, unknown>;
  const graph = [...base['@graph']];
  if (stays.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${buildNextCanonicalUrl(pathname)}#stays`,
      name: `Shortlets in ${guide.name}`,
      numberOfItems: stays.length,
      itemListElement: stays.slice(0, 20).map((stay, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${HAMLET_CANONICAL_ORIGIN}${stayPath(stay)}`,
        name: stay.title,
      })),
    });
  }
  return { ...base, '@graph': graph };
}

export default async function LagosAreaPage({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  const guide = getLagosAreaGuide(area);
  if (!guide) notFound();
  const stays = await loadAreaStays(area);
  const partnerStays = await loadPartnerStays(area);
  const listingTotal = stays.length + partnerStays.length;
  const nearby = guide.nearby.map(getLagosAreaGuide).filter((g): g is LagosAreaGuide => Boolean(g));
  const searchHref = `/stays?area=${encodeURIComponent(guide.searchArea)}`;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id={`hamlet-lagos-area-${guide.slug}-jsonld`} data={AreaSchema(guide, stays)} />

      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">Lagos {guide.side === 'Island' ? 'Island and Lekki' : 'Mainland'}</p>
            <h1 className="hm-display hm-content-title">Shortlets in {guide.name}</h1>
            <p className="hm-body">{guide.summary}</p>
          </div>
        </section>

        <div className="hm-shell hm-section-tight space-y-12">
          <section aria-labelledby="area-stays">
            <div className="hp-head">
              <div>
                <p className="hp-note">{listingTotal} {listingTotal === 1 ? 'listing' : 'listings'} in this catalogue</p>
                <h2 className="hp-h2" id="area-stays">Where you can stay in {guide.name}</h2>
              </div>
              <Link className="hm-link" href={searchHref}>Search {guide.name} with dates</Link>
            </div>
            {stays.length > 0 || partnerStays.length > 0 ? (
              <AreaStayList stays={stays} partnerStays={partnerStays} areaFilter={guide.searchArea} />
            ) : (
              <div className="hp-empty">
                <p className="hp-empty-title">No shortlets in {guide.name} are available in the current catalogue yet.</p>
                <p className="hm-body">Explore what is currently available across Lagos, or try a neighbouring area.</p>
                <div className="hm-chip-row">
                  <Link className="hm-chip" href="/stays">All Lagos shortlets</Link>
                  {nearby.map(item => <Link key={item.slug} className="hm-chip" href={`/lagos/${item.slug}`}>{item.name}</Link>)}
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="area-about" className="hm-area-facts">
            <h2 className="hp-h2" id="area-about">About {guide.name}</h2>
            <dl>
              <div><dt>Includes</dt><dd>{guide.subareas.replaceAll(' · ', ', ')}</dd></div>
              <div><dt>Good for</dt><dd>{guide.summary}</dd></div>
              <div><dt>Booking</dt><dd>Send a request first. You pay only once the partner accepts, and the exact address unlocks after a confirmed, paid booking.</dd></div>
              <div><dt>Price</dt><dd>The nightly price already includes HAMLET&apos;s service fee. Cleaning and the refundable caution deposit are shown separately before you request.</dd></div>
            </dl>
          </section>

          <section aria-labelledby="area-planning" className="hm-area-facts">
            <h2 className="hp-h2" id="area-planning">Is {guide.name} right for your stay?</h2>
            <p className="hm-body">{guide.visitorFit}</p>
            <p className="hm-body" style={{ marginTop: 12 }}>{guide.areaContext}</p>
            <h3 className="mt-6 text-base font-semibold text-ink-900">What to check before you request</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-ink-700">
              {guide.bookingChecks.map(check => <li key={check}>{check}</li>)}
            </ul>
          </section>

          <section aria-labelledby="area-nearby">
            <h2 className="hp-h2" id="area-nearby">Nearby areas</h2>
            <div className="hm-chip-row" style={{ marginTop: 16 }}>
              {nearby.map(item => <Link key={item.slug} className="hm-chip" href={`/lagos/${item.slug}`}>{item.name}</Link>)}
              <Link className="hm-chip" href="/lagos">Full Lagos guide</Link>
            </div>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
