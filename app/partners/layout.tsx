import type { Metadata } from 'next';
import '@/components/partners/partner-desk.css';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function PartnersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="hm-partner-desk">{children}</div>;
}
