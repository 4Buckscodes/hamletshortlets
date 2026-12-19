import '@/components/ui/hamlet-workspace.css';
import type { Metadata } from 'next';
import { PartnerDeskFrame } from '@/components/partners/PartnerDeskFrame';
import '@/components/partners/partner-desk.css';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return <PartnerDeskFrame>{children}</PartnerDeskFrame>;
}
