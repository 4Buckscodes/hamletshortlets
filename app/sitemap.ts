import type { MetadataRoute } from 'next';
import { HAMLET_CANONICAL_ORIGIN } from '@/lib/structured-data';
import { getPublicSupabase } from '@/lib/supabase-public';
import { LAGOS_AREA_GUIDES } from '@/lib/lagosAreaGuides';
import { BLOG_POSTS } from '@/lib/blogPosts';

/** Revalidate /sitemap.xml every 15 minutes so newly approved stays surface without requiring a redeploy. */
export const revalidate = 900;

const site = HAMLET_CANONICAL_ORIGIN;

function parseValidDate(raw: string | null | undefined): Date | undefined {
  if (!raw) return undefined;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function latestDate(dates: Array<Date | undefined>): Date | undefined {
  return dates.reduce<Date | undefined>((latest, current) => {
    if (!current) return latest;
    return !latest || current.getTime() > latest.getTime() ? current : latest;
  }, undefined);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = getPublicSupabase();
  let approvedRows: Array<{
    id: string;
    slug: string;
    updated_at?: string | null;
    created_at?: string | null;
  }> = [];

  if (db) {
    const { data, error } = await db
      .from('public_properties')
      .select('id,slug,updated_at,created_at')
      .eq('status', 'approved')
      .order('updated_at', { ascending: false })
      .limit(5000);

    if (!error && Array.isArray(data)) approvedRows = data;
  }

  // Sitemap lastmod values must reflect source timestamps, never the date this file was edited.
  const latestInventoryDate = latestDate(
    approvedRows.map(row => parseValidDate(row.updated_at) ?? parseValidDate(row.created_at)),
  );
  const latestBlogDate = latestDate(
    BLOG_POSTS.map(post => parseValidDate(post.dateModified ?? post.datePublished)),
  );

  // The homepage and /stays also mix provider inventory whose source timestamps are not exposed.
  // Omit lastModified rather than implying the HAMLET-owned inventory timestamp covers the whole page.
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: site, changeFrequency: 'daily', priority: 1 },
    { url: `${site}/stays`, changeFrequency: 'hourly', priority: 0.95 },
    { url: `${site}/lagos`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${site}/blog`, ...(latestBlogDate ? { lastModified: latestBlogDate } : {}), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${site}/how-it-works`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${site}/pay-after-host-confirms`, changeFrequency: 'monthly', priority: 0.75 },
    { url: `${site}/fees`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${site}/foreign-card-payment`, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${site}/safety`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${site}/faqs`, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${site}/about`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${site}/contact`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${site}/legal`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${site}/partners/apply`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${site}/llms.txt`, changeFrequency: 'weekly', priority: 0.4 },
    { url: `${site}/llms-full.txt`, changeFrequency: 'weekly', priority: 0.4 },
    { url: `${site}/llms-stays.txt`, ...(latestInventoryDate ? { lastModified: latestInventoryDate } : {}), changeFrequency: 'hourly', priority: 0.5 },
    { url: `${site}/llms.md`, changeFrequency: 'weekly', priority: 0.3 },
    { url: `${site}/llms-full.md`, changeFrequency: 'weekly', priority: 0.3 },
  ];

  for (const post of BLOG_POSTS) {
    const lastModified = parseValidDate(post.dateModified ?? post.datePublished);
    staticRoutes.push({
      url: `${site}/blog/${post.slug}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: 'monthly',
      priority: 0.7,
    });
  }

  // Area guides are editorial landing pages; no lastmod is emitted until their source content
  // has an explicit reviewed/updated timestamp.
  for (const guide of LAGOS_AREA_GUIDES) {
    staticRoutes.push({
      url: `${site}/lagos/${guide.slug}`,
      changeFrequency: 'weekly',
      priority: 0.7,
    });
  }

  for (const property of approvedRows) {
    const lastModified = parseValidDate(property.updated_at) ?? parseValidDate(property.created_at);
    staticRoutes.push({
      url: `${site}/stays/${encodeURIComponent(property.slug || property.id)}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  return staticRoutes;
}
