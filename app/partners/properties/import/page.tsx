import type { Metadata } from 'next';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { PartnerNav } from '../../partner-nav';
import BulkImportForm from './bulk-import-form';

export const metadata: Metadata = {
  title: 'Import many properties from a spreadsheet',
  description:
    'Upload a spreadsheet of properties. Each one is saved as a draft in your partner workspace for you to check and submit for review.',
  robots: { index: false, follow: false },
};

export default function BulkImportPage() {
  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Partner Listing Tools</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Import from a spreadsheet
            </h1>
          </div>
          <PartnerNav current="new-property" />
        </div>

        <div className="mt-8 max-w-4xl">
          <BulkImportForm />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
