import '@/components/ui/hamlet-content.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/JsonLd';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { buildInformationalPageSchema, buildPublicPageMetadata } from '@/lib/structured-data';

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'HAMLET Guest Fees & Shortlet Pricing in Lagos',
  description: 'A clear breakdown of HAMLET guest service fees, cleaning charges, refundable caution deposits and international currency quotes.',
  pathname: '/fees',
});

const schema = buildInformationalPageSchema({
  title: 'HAMLET Guest Fees & Shortlet Pricing',
  description: 'How guest-facing shortlet prices, cleaning charges, caution deposits and FX quotes work on HAMLET.',
  pathname: '/fees',
  breadcrumbName: 'Guest Fees',
});

export default function FeesPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-fees-jsonld" data={schema} />
      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">Clear pricing</p>
            <h1 className="hm-display hm-content-title">Know what you pay. <em>Before you book.</em></h1>
            <p className="hm-body hm-content-intro">HAMLET shows the guest-facing stay price and applicable charges before you submit a booking request.</p>
          </div>
        </section>
        <div className="hm-shell hm-section-tight space-y-8">
          <section>
            <h2 className="hm-h2">How the price is made up</h2>
            <div className="mt-4 space-y-4">
              <article className="card p-5">
                <h3 className="hm-h3">Accommodation and guest service fee</h3>
                <p className="hm-body mt-2">The displayed domestic nightly stay price includes the owner’s agreed accommodation rate plus HAMLET’s 20% guest service fee. This fee is included upfront and is not added a second time at checkout.</p>
              </article>
              <article className="card p-5">
                <h3 className="hm-h3">Cleaning and turnover</h3>
                <p className="hm-body mt-2">Where a listing has a cleaning or turnover charge, it is shown separately before you request the stay.</p>
              </article>
              <article className="card p-5">
                <h3 className="hm-h3">Refundable caution deposit</h3>
                <p className="hm-body mt-2">Where a stay has a caution deposit, you pay it together with your booking and it is itemised separately. It is not part of the accommodation price, does not attract the guest service fee, and is returned after check-out under the booking’s inspection terms.</p>
              </article>
              <article className="card p-5">
                <h3 className="hm-h3">International currency quotes</h3>
                <p className="hm-body mt-2">HAMLET can display USD, GBP and EUR equivalents using its active reference exchange rate. HAMLET adds no exchange-rate markup to these amounts. The displayed equivalent is valid for 30 minutes, and payment is charged in Nigerian naira (NGN) through Paystack. Any currency conversion on a foreign card is applied by your card issuer or the payment route.</p>
              </article>
            </div>
          </section>
          <p className="hm-body">The final itemised amount shown in your booking flow is the amount to review before payment. Never send payment directly to a host or partner.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/how-it-works" className="hm-btn hm-btn-primary">How booking works</Link>
            <Link href="/faqs" className="hm-link">Read guest FAQs</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
