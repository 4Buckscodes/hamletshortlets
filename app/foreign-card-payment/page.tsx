import '@/components/ui/hamlet-content.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/JsonLd';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { buildInformationalPageSchema, buildPublicPageMetadata } from '@/lib/structured-data';

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Foreign Card Payments & FX',
  description: 'How HAMLET displays USD, GBP and EUR shortlet quotes for international guests, with no exchange-rate markup and payment in naira.',
  pathname: '/foreign-card-payment',
});

const schema = buildInformationalPageSchema({
  title: 'International Payments on HAMLET',
  description: 'International currency display, display-rate validity and naira payment information for HAMLET guests.',
  pathname: '/foreign-card-payment',
  breadcrumbName: 'International Payments',
});

export default function ForeignCardPaymentPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-international-payment-jsonld" data={schema} />
      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">For guests booking from abroad</p>
            <h1 className="hm-display hm-content-title">See your quote in <em>your currency.</em></h1>
            <p className="hm-body hm-content-intro">HAMLET supports international price display while keeping booking settlement in Nigerian naira.</p>
          </div>
        </section>
        <div className="hm-shell hm-section-tight space-y-6">
          <section className="card p-6">
            <h2 className="hm-h2">How international quotes work</h2>
            <ul className="mt-4 list-disc space-y-3 pl-5">
              <li>Eligible international quotes can be displayed in USD, GBP or EUR.</li>
              <li>The amount is the naira total divided by HAMLET’s active reference exchange rate. HAMLET adds no exchange-rate markup, margin or fee.</li>
              <li>The displayed equivalent is valid for 30 minutes. If it expires, review the refreshed figure; the naira amount you pay does not change with it.</li>
              <li>Payment is processed through Paystack and charged in NGN. If you pay with a foreign card, the conversion is applied by your card issuer or the payment route, not by HAMLET, and the rate and any charges may differ from the displayed equivalent.</li>
            </ul>
          </section>
          <section className="card p-6">
            <h2 className="hm-h3">About foreign-issued cards</h2>
            <p className="hm-body mt-2">Card acceptance can depend on the payment method presented at checkout, the issuing bank and its international transaction settings. HAMLET does not guarantee that every foreign-issued card will be accepted. Check the payment options shown in your account at checkout, and contact your bank if a transaction is declined.</p>
          </section>
          <p className="hm-body">For your protection, pay only through the Paystack checkout opened inside your HAMLET account. Do not transfer money directly to a host or agent.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/fees" className="hm-btn hm-btn-primary">View guest fees</Link>
            <Link href="/how-it-works" className="hm-link">How booking works</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
