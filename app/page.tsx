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
import { V0HomeExperience, type HomeCardSlot } from './v0-home-experience';
import { HomeRayPropCard, HomeStayCard } from '@/components/site/HomeStayCards';
import { getRayPropPublicListings } from '@/lib/rayprop-public';
import { hasOwnStayPhoto, hasProviderStayPhoto } from '@/lib/stayPhotos';

export const revalidate = 60;

export const metadata: Metadata = {
  ...buildPublicPageMetadata({
    title: 'HAMLET.REST — Shortlets in Lagos. Your stay, sorted.',
    description:
      'Discover shortlet stays across Lagos Island and Mainland, compare listing details and verification status, and request your stay through HAMLET.',
    pathname: '/',
  }),
  title: {
    absolute: 'Shortlets in Lagos | HAMLET.REST',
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

  // The stay cards are drawn here, on the server, so the browser never has to run them. The first card of each pool gets
  // the high-priority photo; the homepage shuffles the rest but never moves the first few.
  const ownCards: HomeCardSlot[] = featuredStays.map(({ stay }, index) => ({ id: stay.id, node: <HomeStayCard stay={stay} priority={index === 0} /> }));
  const partnerCards: HomeCardSlot[] = rayPropStays.map((stay, index) => ({
    id: stay.id || stay.unique_listing_id || `home-listing-${index}`,
    node: <HomeRayPropCard stay={stay} priority={index === 0} />,
  }));
  const fanPartner = rayPropStays.map(stay => ({ id: stay.id, unique_listing_id: stay.unique_listing_id, listing_images: stay.listing_images }));

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-homepage-jsonld" data={pageSchema} />

      <main style={{ flex: 1 }}>
        <V0HomeExperience ownCards={ownCards} partnerCards={partnerCards} fanOwn={featuredStays.map(({ stay }) => ({ image_urls: stay.image_urls ?? [] }))} fanPartner={fanPartner} />
      </main>

      <SiteFooter />
    </div>
  );
}
