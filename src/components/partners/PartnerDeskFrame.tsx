'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HamletMark } from '@/components/Logo';

const items = [
  { href: '/partners', label: 'Overview', group: 'Workspace', match: (p: string) => p === '/partners' },
  { href: '/partners/marketing', label: 'Share & Studio', group: 'Workspace', match: (p: string) => p.startsWith('/partners/marketing') },
  { href: '/partners/analytics', label: 'Performance', group: 'Workspace', match: (p: string) => p.startsWith('/partners/analytics') },
  { href: '/partners/bookings', label: 'Booking requests', group: 'Workspace', match: (p: string) => p.startsWith('/partners/bookings') },
  { href: '/partners/availability', label: 'Calendar', group: 'Grow', match: (p: string) => p.startsWith('/partners/availability') },
  { href: '/partners/deals', label: 'Owner-agent deals', group: 'Grow', match: (p: string) => p.startsWith('/partners/deals') },
  { href: '/partners/earnings', label: 'Earnings & referrals', group: 'Grow', match: (p: string) => p.startsWith('/partners/earnings') },
  { href: '/partners/profile', label: 'Profile & payout', group: 'Account', match: (p: string) => p.startsWith('/partners/profile') },
];

const workspacePrefixes = ['/partners/marketing', '/partners/analytics', '/partners/bookings', '/partners/availability', '/partners/deals', '/partners/earnings', '/partners/profile'];

export function PartnerDeskFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/partners';
  const [menuOpen, setMenuOpen] = useState(false);
  const isWorkspace = pathname === '/partners' || workspacePrefixes.some(path => pathname.startsWith(path));

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  if (!isWorkspace) return <div className="hm-partner-desk">{children}</div>;

  return (
    <div className="hm-partner-desk hm-partner-desk-frame">
      <div className="pd-mobilebar">
        <Link className="pd-brand" href="/partners" aria-label="HAMLET Partner Desk home">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET<span className="pd-brand-sub">PARTNER DESK</span></span>
        </Link>
        <button className="pd-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="pd-navigation" onClick={() => setMenuOpen(value => !value)}>
          <span className="pd-menu-icon" aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </div>
      <button className={`pd-scrim${menuOpen ? ' is-open' : ''}`} type="button" aria-label="Close navigation menu" tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside id="pd-navigation" className={`pd-sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Partner Desk">
        <Link className="pd-brand pd-desktop-brand" href="/partners" aria-label="HAMLET Partner Desk home">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET<span className="pd-brand-sub">PARTNER DESK</span></span>
        </Link>
        <p className="pd-nav-label">WORKSPACE</p>
        <nav className="pd-nav" aria-label="Partner workspace">
          {(['Workspace', 'Grow', 'Account'] as const).map(group => (
            <div className="pd-nav-group" key={group}>
              <p className="pd-nav-group-label">{group}</p>
              {items.filter(item => item.group === group).map(item => {
                const active = item.match(pathname);
                return <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} aria-current={active ? 'page' : undefined}>
                  <span className="pd-nav-dot" aria-hidden="true" />{item.label}
                </Link>;
              })}
            </div>
          ))}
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
