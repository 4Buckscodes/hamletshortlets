import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { PartnerNav } from '../../partner-nav';
import PropertySubmissionForm from './property-submission-form';

export const metadata: Metadata = {
  title: 'Submit a Lagos Property Listing',
  description:
    'Submit a Lagos shortlet listing for HAMLET review in seven short steps with photo uploads, draft saving and live pricing preview.',
  robots: { index: false, follow: false },
};

export default function NewPropertySubmissionPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Partner Listing Wizard</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Submit a Lagos stay
            </h1>
          </div>
          <PartnerNav current="new-property" />
        </div>

        <div className="mt-8 max-w-3xl">
          <p className="mb-4 text-sm text-ink-700">
            Managing many properties?{' '}
            <Link href="/partners/properties/import" className="hm-link">
              Import them from a spreadsheet
            </Link>
            .
          </p>
          <PropertySubmissionForm />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
