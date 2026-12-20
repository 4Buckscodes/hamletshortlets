import '@/components/ui/hamlet-workspace.css';
import '@/components/partners/partner-desk.css';
import type { Metadata } from 'next';
import { AdminDeskFrame } from '@/components/admin/AdminDeskFrame';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminDeskFrame>{children}</AdminDeskFrame>;
}
