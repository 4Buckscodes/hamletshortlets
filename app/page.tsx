import type { Metadata } from 'next';
import { JsonLd } from '@/components/seo/JsonLd';
import { getPublicSupabase } from '@/lib/supabase-public';
import { PUBLIC_VIEW_SELECT, toPublicStayRecord, type PublicStayRecord } from '@/lib/next-supabase';
import { prioritiseIkateProperties } from '@/lib/property-priority';
import {
  buildHomepageSchema,
  buildPublicPageMetadata,
} from '@/lib/structured-data';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { V0HomeExperience } from './v0-home-experience';
import { getRayPropPublicListings } from '@/lib/rayprop-public';

export const revalidate = 60;

export const metadata: Metadata = {
  ...buildPublicPageMetadata({
    title: 'HAMLET.REST — Your stay, sorted.',
    description:
      'Verified shortlet apartments across Lagos Island and Lagos Mainland — clear details, trusted hosts, and straightforward booking requests.',
    pathname: '/',
  }),
  title: {
    absolute: 'HAMLET.REST — Your stay, sorted.',
  },
  alternates: {
    canonical: 'https://hamlet.rest',
    types: {
      'text/plain': '/llms.txt',
    },
  },
};

export default async function HomePage() {
  const db = getPublicSupabase();
  let approvedStays: PublicStayRecord[] = [];

  if (db) {
    const { data, error } = await db
      .from('public_properties')
      .select(PUBLIC_VIEW_SELECT)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(36);
    if (!error) {
      approvedStays = prioritiseIkateProperties(
        (data ?? []).map(row => toPublicStayRecord(row as Record<string, unknown>)),
      );
    }
  }

  const rayPropStays = await getRayPropPublicListings({ state: 'Lagos' });

  const pageSchema = buildHomepageSchema({ approvedStays });

  // The homepage shows six stays as cover photos only; the full gallery lives on each stay's page.
  // Send each card its cover (plus two fallbacks in case one fails to load) and the gallery size.
  const featuredStays = approvedStays.slice(0, 6).map(stay => {
    const photos = (stay.image_urls ?? []).map(url => url.trim()).filter(Boolean);
    return { stay: { ...stay, image_urls: photos.slice(0, 3) }, photoCount: photos.length };
  });

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-homepage-jsonld" data={pageSchema} />

      <main style={{ flex: 1 }}>
        <V0HomeExperience featuredStays={featuredStays} rayPropStays={rayPropStays} />
      </main>

      <SiteFooter />
    </div>
  );
}
