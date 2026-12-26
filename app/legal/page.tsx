import '@/components/ui/hamlet-content.css';
import Link from 'next/link';
import type { Metadata } from 'next';
import { JsonLd } from '@/components/seo/JsonLd';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { APPROVED_OWNER_SERVICES_POLICY_COPY } from '@/lib/pricing';
import {
  buildInformationalPageSchema,
  buildPublicPageMetadata,
} from '@/lib/structured-data';

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Legal, Privacy & Marketplace Terms',
  description:
    'Terms of use, Nigeria Data Protection Regulation (NDPR) privacy notice, pricing & caution deposit policies, and partner terms for HAMLET.REST.',
  pathname: '/legal',
});

const LEGAL_PAGE_SCHEMA = buildInformationalPageSchema({
  title: 'Legal, Privacy & Marketplace Terms | HAMLET',
  description:
    'Terms of use, Nigeria Data Protection Regulation (NDPR) privacy notice, pricing & caution deposit policies, and partner terms for HAMLET in Lagos.',
  pathname: '/legal',
  breadcrumbName: 'Legal, Privacy & Marketplace Terms',
});

export default function LegalPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-legal-jsonld" data={LEGAL_PAGE_SCHEMA} />

      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">Legal &amp; Policies · Abundance Abodes</p>
            <h1 className="hm-display hm-content-title">
              Marketplace terms, privacy &amp;{' '}
              <em>NDPR disclosures.</em>
            </h1>
            <p className="hm-body hm-content-intro">
              Effective October 2026 · Operated by Abundance Abodes (Lagos, Nigeria).
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6 sm:py-14">
          <section data-hamlet-reveal id="terms" className="card p-6">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              1. Marketplace role &amp; booking confirmation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              HAMLET.REST connects guests with Lagos shortlet listings from HAMLET’s catalogue and partner-provider catalogues. The source and verification status are listing-specific. A booking is confirmed only after the partner accepts the requested dates and full stay payment is verified via Paystack.
            </p>
          </section>

          <section data-hamlet-reveal id="verification" className="card p-6">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              2. Listing review &amp; verification
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              For HAMLET-onboarded listings, partners must hold ownership or documented authority for every submitted property. HAMLET records four pillars — Ownership, Identity, Authority to List, and Physical Inspection — and labels unreviewed declarations honestly. “Verified by HAMLET” appears only when all four recorded checks are complete; an approved listing is not automatically verified. RayProp-sourced partner inventory is identified separately and is not represented as having passed HAMLET’s four-pillar review.
            </p>
          </section>

          <section data-hamlet-reveal id="pricing" className="card p-6">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              3. Pricing, FX quotes, cancellations &amp; caution deposits
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-600">
              <li>
                <strong>Domestic stay pricing:</strong> Displayed NGN stay prices include the owner’s agreed rate plus HAMLET’s 20% guest service fee upfront and any stated cleaning charge.
              </li>
              <li>
                <strong>USD, GBP &amp; EUR amounts:</strong> Foreign-currency amounts are display-only equivalents at HAMLET’s active reference rate (30-minute validity) with no exchange-rate markup. Payment is charged in NGN via Paystack.
              </li>
              <li>
                <strong>Refundable caution deposits:</strong> Paid together with the booking, itemised separately with no service fee, and released after post-checkout inspection.
              </li>
              <li>
                <strong>Holds &amp; cancellations:</strong> Accepted requests hold dates for 2 hours awaiting payment; unpaid holds then expire automatically and the dates are released. Unpaid requests can be cancelled free of charge; paid bookings follow the listing’s cancellation terms.
              </li>
            </ul>
          </section>

          <section data-hamlet-reveal id="privacy" className="card p-6">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              4. Privacy &amp; NDPR notice
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              Under Nigeria Data Protection Act / NDPR principles, HAMLET collects only the account, booking, and verification data required to operate stays and resolve disputes. Card details are processed by Paystack and never stored on HAMLET. Private records are restricted to the guest, authorised partner, and HAMLET administrators. Contact <strong>hello@hamlet.rest</strong> for data requests.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              <strong>Cookies and analytics.</strong> HAMLET uses Google Analytics only if you accept analytics cookies in the banner. It counts page views on public pages so we can see which guides and areas help guests find a shortlet. It is never used on sign-in, account, partner or admin pages, and advertising storage stays off. Choose Decline, or use Cookie settings in the footer at any time, to change your choice.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              <strong>Messages to the team.</strong> When you send a message through Horatio, we keep your name, your email or phone number and what you wrote, so a person can reply. Only HAMLET administrators can read it. We may use an AI assistant to help draft an answer. Before we do, we remove names, contact details and booking references. You can ask us to erase a message at <strong>hello@hamlet.rest</strong>.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              <strong>Guest ID.</strong> Before your first payment you upload one valid ID (passport, driver&apos;s licence, NIN card or voter&apos;s card) so HAMLET can verify who is staying. It is stored privately and is visible only to you and HAMLET administrators. It is never shown to hosts or partners and is never used for marketing. You upload it once and are not asked again. HAMLET keeps it while your account is active and as long as the law requires, and you can ask for it to be deleted at <strong>hello@hamlet.rest</strong>.
            </p>
          </section>

          <section data-hamlet-reveal id="partners" className="card p-6">
            <h2 className="font-display text-2xl font-bold text-ink-900">
              5. Owner services, partner &amp; referral terms
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              {APPROVED_OWNER_SERVICES_POLICY_COPY}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ink-600">
              Closing agent commissions and 90-day recurring partner referral rewards accrue only on completed, non-refunded bookings attributed under active platform rules.
            </p>
          </section>

          <div className="flex flex-wrap gap-3 pt-3">
            <Link href="/safety" className="secondary-button">
              Trust &amp; safety overview
            </Link>
            <Link href="/stays" className="primary-button">
              Explore Lagos shortlets
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
