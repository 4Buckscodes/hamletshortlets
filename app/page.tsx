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
import { hasOwnStayPhoto, hasProviderStayPhoto } from '@/lib/stayPhotos';

export const revalidate = 60;

export const metadata: Metadata = {
  ...buildPublicPageMetadata({
    title: 'HAMLET.REST — Verified Shortlets in Lagos. Your stay, sorted.',
    description:
      'Verified shortlet apartments across Lagos Island and Lagos Mainland — clear details, trusted hosts, and straightforward booking requests.',
    pathname: '/',
  }),
  title: {
    absolute: 'HAMLET.REST — Verified Shortlets in Lagos. Your stay, sorted.',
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
      .limit(48);
    if (!error) {
      // Stays without a photo are not shown.
      approvedStays = prioritiseIkateProperties(
        (data ?? []).map(row => toPublicStayRecord(row as Record<string, unknown>)).filter(hasOwnStayPhoto),
      );
    }
  }

  // A pool larger than the eight shown, so the homepage can pick a different set for each visitor.
  const rayPropStays = (await getRayPropPublicListings({ state: 'Lagos' }, 24)).filter(hasProviderStayPhoto);

  const pageSchema = buildHomepageSchema({ approvedStays });

  // Prepare a pool of up to twenty-four (the page shows sixteen of them in a fresh random order for each visitor); cover-only cover-only HAMLET stays; the homepage balances these with up to eight RayProp listings.
  const featuredStays = approvedStays.slice(0, 24).map(stay => {
    const cover = (stay.image_urls ?? []).map(url => url.trim()).find(Boolean);
    return { stay: { ...stay, image_urls: cover ? [cover] : [] } };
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
