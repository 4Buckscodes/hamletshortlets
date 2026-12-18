# HAMLET SEO Operations Runbook

**Reviewed:** 18 December 2026  
**Canonical origin:** https://hamlet.rest  
**Application:** Next.js App Router on Vercel, project hamletshortlets-jonn

This runbook separates code already present in the application from external search-platform setup and ongoing growth work. A successful deployment does not prove that Google or Bing has indexed a URL.

## 1. Canonical and crawl configuration

- https://hamlet.rest is the canonical origin used by Next.js metadata, structured data, sitemap and robots generation.
- Vercel has both hamlet.rest and www.hamlet.rest verified on the Next.js project. www.hamlet.rest redirects to the apex with HTTP 308.
- Vercel's NEXT_PUBLIC_SITE_URL is still set to www.hamlet.rest in all environments; align it to https://hamlet.rest and redeploy so generated share-artwork links use the canonical host directly.
- https://hamlet.rest/robots.txt advertises the XML sitemap and defines crawler access.
- https://hamlet.rest/sitemap.xml is generated dynamically. Approved HAMLET-owned properties are sourced from the approved-only public_properties view.
- Property detail URLs use /stays/{slug}. Legacy ID URLs redirect to the readable slug and preserve query parameters.
- Guest, admin, auth and partner workspace routes must remain out of search results. The private payout verification form has explicit noindex, nofollow metadata and is not in the sitemap.
- The LLM discovery feeds (/llms.txt, /llms-full.txt, /llms-stays.txt, and Markdown variants) supplement, but do not replace, crawlable HTML pages and conventional SEO.

Do not add a URL to the sitemap unless it is canonical, publicly accessible, indexable, and useful to a searcher. Only publish lastModified when it represents a real significant content change.

## 2. Google Search Console setup

An owner of the hamlet.rest domain must complete the following:

1. Add the Domain property hamlet.rest in Google Search Console.
2. Verify ownership using the DNS TXT record Google supplies. Keep the record in the domain's DNS; do not paste credentials into source control.
3. Submit https://hamlet.rest/sitemap.xml in the Sitemaps report.
4. Inspect the homepage, /stays, one live property slug, /lagos, one area guide, and one blog post with URL Inspection.
5. Check page fetch, indexing allowed, user-declared canonical, Google-selected canonical and referring sitemap.
6. Request indexing for priority pages after successful live tests. Repeat only after meaningful updates.

Optional HTML-tag verification is supported by NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION. Set the token value supplied by Google in the Vercel Production environment and redeploy. DNS verification is preferred for the Domain property and does not require this variable.

## 3. Analytics and conversion measurement

GA4 consent handling is already implemented in src/components/site/AnalyticsConsent.tsx. It does not load until a visitor accepts analytics cookies and excludes private account and partner routes.

To activate it:

1. Create or select HAMLET's GA4 web data stream for https://hamlet.rest.
2. Add the stream's Measurement ID (G-...) as NEXT_PUBLIC_GA_MEASUREMENT_ID in Vercel Production and Preview.
3. Redeploy so the public environment variable is included in the client bundle.
4. Test both consent choices. Decline must keep analytics off; Accept should send page views for public routes.
5. Configure and validate key events for listing views, booking-request starts, completed requests and confirmed bookings. Do not treat page views as bookings.

Do not add personal, payment-card, identity-verification or other sensitive information to analytics events.

## 4. Technical SEO release checks

For each SEO release:

- Run lint, unit/PGlite tests, production build and Playwright guest journeys.
- Check rendered HTML metadata on the homepage, catalogue, property detail, area guide, blog and policy pages.
- Confirm each public page has a useful unique title, description and self-canonical URL.
- Confirm property schema matches the visible listing and uses the canonical slug URL. Do not invent ratings, reviews, availability, coordinates or prices.
- Confirm private pages return noindex metadata and are absent from the sitemap.
- Confirm the sitemap contains only canonical, public, indexable URLs and uses genuine modification dates.
- Check robots rules, OG/Twitter images, image alt text, mobile rendering and internal links.
- Review Core Web Vitals at the 75th percentile for mobile and desktop: LCP <= 2.5s, INP <= 200ms, CLS <= 0.1.

## 5. Organic growth work

Technical SEO makes pages discoverable; it does not create demand or guarantee rankings. Use Search Console and keyword research to prioritise:

- High-intent Lagos searches: shortlets in Lagos, serviced apartments in Lagos, shortlets in Lekki, Ajah, Ikoyi, Victoria Island, Ikeja and Yaba.
- Long-tail booking questions: shortlet fees, payment after host confirmation, foreign-card payment, backup power, guest limits, deposits and safety.
- Location pages only where the content is genuinely useful and current. Avoid thin doorway pages that simply swap neighbourhood names.
- Editorial guides with original local detail, clear authorship/review dates and contextual links to real inventory.
- Credible partner, travel, local business and property-industry mentions. Do not buy spam links or mass-publish near-duplicate pages.

## 6. External dependencies and current blockers

The codebase supports Google Search Console verification and GA4, but production environment inspection found no NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION or NEXT_PUBLIC_GA_MEASUREMENT_ID configured. Search Console ownership, sitemap submission, indexing coverage, keyword positions and field Core Web Vitals therefore remain external verification tasks.

Do not claim the SEO system is fully operational until the site owner completes Search Console verification and GA4 setup, the sitemap is accepted, priority URLs are inspected, and baseline traffic/performance data is available.