import '@/components/ui/hamlet-content.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/JsonLd';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { buildInformationalPageSchema, buildPublicPageMetadata } from '@/lib/structured-data';

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Pay Only After the Host Confirms | HAMLET',
  description: 'HAMLET booking requests do not charge you immediately. The host confirms availability first, then you pay securely through your account.',
  pathname: '/pay-after-host-confirms',
});

const schema = buildInformationalPageSchema({
  title: 'Pay Only After the Host Confirms',
  description: 'The HAMLET booking request, host acceptance and payment confirmation process.',
  pathname: '/pay-after-host-confirms',
  breadcrumbName: 'Pay After Host Confirms',
});

export default function PayAfterHostConfirmsPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-pay-after-confirm-jsonld" data={schema} />
      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">Booking protection</p>
            <h1 className="hm-display hm-content-title">Request first. <em>Pay after acceptance.</em></h1>
            <p className="hm-body hm-content-intro">Sending a booking request does not charge your card or confirm a reservation.</p>
          </div>
        </section>
        <div className="hm-shell hm-section-tight space-y-8">
          <ol className="hm-steps">
            <li className="hm-step"><span className="hm-step-num">01</span><div><h2 className="hm-h3">Send your request</h2><p className="hm-body">Choose the dates and guest count, review the itemised amount and submit a booking request. No payment is taken at this stage.</p></div></li>
            <li className="hm-step"><span className="hm-step-num">02</span><div><h2 className="hm-h3">The host checks and accepts</h2><p className="hm-body">The host or authorised partner confirms availability and accepts the request. Only after acceptance does the payment window begin.</p></div></li>
            <li className="hm-step"><span className="hm-step-num">03</span><div><h2 className="hm-h3">Pay within two hours</h2><p className="hm-body">You have two hours to pay through Paystack inside your HAMLET account. You can ask the host once for a 30-minute extension. An unpaid hold expires automatically and the dates are released.</p></div></li>
            <li className="hm-step"><span className="hm-step-num">04</span><div><h2 className="hm-h3">Payment is verified</h2><p className="hm-body">Your booking is confirmed only after HAMLET verifies the Paystack payment. Keep all payments inside your HAMLET account.</p></div></li>
          </ol>
          <div className="flex flex-wrap gap-3">
            <Link href="/stays" className="hm-btn hm-btn-primary">Explore available stays</Link>
            <Link href="/faqs" className="hm-link">Guest FAQs</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
