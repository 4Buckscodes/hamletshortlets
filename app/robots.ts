import type { MetadataRoute } from 'next';
import { HAMLET_CANONICAL_ORIGIN } from '@/lib/structured-data';

const PRIVATE_ROUTES = [
  '/account',
  '/account/',
  '/signup',
  '/wayfinder',
  '/wayfinder/',
  '/partner',
  '/partner/',
  '/admin',
  '/admin/',
  '/partners/analytics',
  '/partners/bookings',
  '/partners/availability',
  '/partners/marketing',
  '/partners/properties',
  '/partners/earnings',
  '/partners/profile',
  '/partners/start',
  '/signin',
  '/auth/',
  '/api/',
  '/legacy',
];

const AI_DISCOVERY_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'CCBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'Meta-ExternalAgent',
  'DuckAssistBot',
];

const PUBLIC_AI_ROUTES = [
  '/',
  '/stays',
  '/lagos',
  '/blog',
  '/how-it-works',
  '/pay-after-host-confirms',
  '/fees',
  '/foreign-card-payment',
  '/safety',
  '/about',
  '/faqs',
  '/legal',
  '/contact',
  '/partners/apply',
  '/llms.txt',
  '/llms-full.txt',
  '/llms-stays.txt',
  '/llms.md',
  '/llms-full.md',
  '/api/og/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/og/', '/partner/register'],
        disallow: PRIVATE_ROUTES,
      },
      {
        userAgent: AI_DISCOVERY_BOTS,
        allow: [...PUBLIC_AI_ROUTES, '/partner/register'],
        disallow: PRIVATE_ROUTES,
      },
    ],
    sitemap: `${HAMLET_CANONICAL_ORIGIN}/sitemap.xml`,
    host: HAMLET_CANONICAL_ORIGIN,
  };
}
