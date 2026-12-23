import '@/components/ui/hamlet-content.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildFaqPageSchema,
  buildPublicPageMetadata,
} from '@/lib/structured-data';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FaqExplorer, type FaqEntry } from './faq-explorer';

export const metadata: Metadata = buildPublicPageMetadata({
  title: 'Shortlet Booking FAQs',
  description:
    'Answers to common questions about booking shortlets in Lagos on HAMLET.REST — photos, power backup, transparent fees, check-in, payments, and support.',
  pathname: '/faqs',
});

const FAQ_ITEMS: readonly FaqEntry[] = [
  {
    q: '1. Are the pictures on HAMLET real?',
    a: 'For HAMLET-onboarded listings, photos are reviewed as part of the physical inspection. RayProp-sourced partner listings come from a separate catalogue and are not presented as having completed HAMLET’s four-pillar review. Check the source and any verification badge or status shown; if anything does not match when you arrive, report it from your booking.',
    category: 'trust',
  },
  {
    q: '2. What happens if there is a power outage?',
    a: 'Backup power (24/7 estate supply, inverter, or generator) is listed under each shortlet’s amenities.',
    category: 'stay',
  },
  {
    q: '3. How do I know if a shortlet is safe?',
    a: 'Check the listing source, its verification badge or status, security amenities, and house rules. The “Verified by HAMLET” badge is reserved for HAMLET-onboarded listings with all four recorded checks complete; RayProp-sourced partner listings are not presented as having passed that review.',
    category: 'trust',
  },
  {
    q: '4. Are there hidden fees?',
    a: 'No. Shortlet rates include our 20% guest service fee upfront, show cleaning charges clearly, and itemise any refundable caution deposit, which is paid together with your booking. USD, GBP and EUR amounts are display-only equivalents at HAMLET’s reference rate with no markup, and payment is charged in NGN through Paystack.',
    category: 'pricing',
  },
  {
    q: '5. How does check-in work?',
    a: 'Arrival and check-in details unlock in your HAMLET account once confirmed.',
    category: 'stay',
  },
  {
    q: '6. Is my booking confirmed when I send a request?',
    a: 'No. The host confirms dates first. You then have 2 hours to pay through Paystack, and your booking is confirmed once the payment is verified. If you need a little longer, you can ask the host once for 30 more minutes from My Bookings.',
    category: 'pricing',
  },
  {
    q: '7. Can I cancel and get a refund?',
    a: 'Unpaid requests can be cancelled free of charge. Paid bookings follow the cancellation terms on your reservation.',
    category: 'pricing',
  },
  {
    q: '8. What if the apartment is not as described?',
    a: 'Report it immediately via My Account → Report Issue.',
    category: 'trust',
  },
  {
    q: '9. Are Wi-Fi and air conditioning included?',
    a: 'Yes where listed — check each apartment’s amenities list.',
    category: 'stay',
  },
  {
    q: '10. Can I book for a family or group?',
    a: 'Yes, within the stated guest limit. Unauthorised parties are prohibited.',
    category: 'stay',
  },
  {
    q: '11. Can I pay the owner directly?',
    a: 'No. Pay only via Paystack inside your HAMLET account so your booking and deposit stay protected.',
    category: 'pricing',
  },
  {
    q: '12. How do I get help during my stay?',
    a: 'Use My Account → Report Issue. In an emergency, contact local emergency services first.',
    category: 'trust',
  },
  {
    q: '13. Can I pay with a foreign-issued card?',
    a: 'HAMLET can display eligible prices in USD, GBP or EUR, but payment settles in Nigerian naira through Paystack. Whether a foreign-issued card is accepted depends on the payment method available at checkout and the card issuer. HAMLET cannot guarantee acceptance of every international card. Your bank may also apply its own foreign-transaction charges.',
    category: 'pricing',
  },
];

export default function FaqsPage() {
  const faqSchema = buildFaqPageSchema([...FAQ_ITEMS]);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <JsonLd id="hamlet-faqs-jsonld" data={faqSchema} />

      <main className="hm-main hm-content" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive hm-content-hero">
          <div className="hm-shell hm-band-inner">
            <p className="hm-label">Shortlet FAQs</p>
            <h1 className="hm-display hm-content-title">
              Straight <em>answers.</em>
            </h1>
          </div>
        </section>

        <FaqExplorer items={FAQ_ITEMS} />
        <section className="hm-shell hm-section-tight border-t border-ink-100">
          <p className="hm-label">More booking details</p>
          <div className="mt-4 flex flex-wrap gap-4">
            <Link href="/fees" className="hm-link">Guest fees and pricing</Link>
            <Link href="/pay-after-host-confirms" className="hm-link">When payment is due</Link>
            <Link href="/foreign-card-payment" className="hm-link">International payments</Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
