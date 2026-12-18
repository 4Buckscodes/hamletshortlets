'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/partners', label: 'Overview', match: (p: string) => p === '/partners' },
  { href: '/partners/marketing', label: 'Share & Studio', match: (p: string) => p.startsWith('/partners/marketing') },
  { href: '/partners/analytics', label: 'Performance', match: (p: string) => p.startsWith('/partners/analytics') },
  { href: '/partners/bookings', label: 'Booking requests', match: (p: string) => p.startsWith('/partners/bookings') },
  { href: '/partners/availability', label: 'Calendar', match: (p: string) => p.startsWith('/partners/availability') },
  { href: '/partners/deals', label: 'Owner-agent deals', match: (p: string) => p.startsWith('/partners/deals') },
  { href: '/partners/earnings', label: 'Earnings & referrals', match: (p: string) => p.startsWith('/partners/earnings') },
  { href: '/partners/profile', label: 'Profile & payout', match: (p: string) => p.startsWith('/partners/profile') },
];

const workspacePaths = items.map(item => item.href);

export function PartnerDeskFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/partners';
  const isWorkspace = workspacePaths.some(path => path === pathname) ||
    ['/partners/marketing', '/partners/analytics', '/partners/bookings', '/partners/availability', '/partners/deals', '/partners/earnings', '/partners/profile'].some(path => pathname.startsWith(path));

  if (!isWorkspace) return <div className="hm-partner-desk">{children}</div>;

  return (
    <div className="hm-partner-desk hm-partner-desk-frame">
      <aside className="pd-sidebar" aria-label="Partner Desk">
        <Link className="pd-brand" href="/partners" aria-label="HAMLET Partner Desk home">
          <span className="pd-brand-mark">H</span>
          <span>HAMLET<span className="pd-brand-sub">PARTNER DESK</span></span>
        </Link>
        <p className="pd-nav-label">WORKSPACE</p>
        <nav className="pd-nav" aria-label="Partner workspace">
          {items.map(item => {
            const active = item.match(pathname);
            return <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}>
              <span className="pd-nav-dot" aria-hidden="true" />{item.label}
            </Link>;
          })}
        </nav>
        <div className="pd-sidebar-bottom">
          <Link className="pd-add-listing" href="/partners/properties/new">＋ Add a listing</Link>
          <p>Your stay, sorted.</p>
          <Link href="/partners/apply">Partner support & onboarding</Link>
        </div>
      </aside>
      <div className="pd-content">{children}</div>
    </div>
  );
}
