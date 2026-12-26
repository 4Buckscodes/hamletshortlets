'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck, ClipboardCheck, House, IdCard, Layers, LifeBuoy, Mail, MapPin, MessagesSquare, Network, Scale, ScrollText, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useModalFocus } from '@/components/site/use-modal-focus';
import { HamletMark } from '@/components/Logo';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { DeskPalette, initialsOf, type PaletteItem } from '@/components/partners/PartnerDeskFrame';

type Item = { href: string; label: string; group: string; icon: LucideIcon; match: (p: string) => boolean };

const starts = (prefix: string) => (p: string) => p.startsWith(prefix);

const items: Item[] = [
  { href: '/admin', label: 'Overview', group: 'Operations', icon: House, match: p => p === '/admin' },
  { href: '/admin/bookings', label: 'Bookings', group: 'Operations', icon: CalendarCheck, match: starts('/admin/bookings') },
  { href: '/admin/issues', label: 'Issues', group: 'Operations', icon: LifeBuoy, match: starts('/admin/issues') },
  { href: '/admin/boardroom', label: 'Boardroom', group: 'Operations', icon: MessagesSquare, match: starts('/admin/boardroom') },
  { href: '/admin/communications', label: 'Communications', group: 'Operations', icon: Mail, match: starts('/admin/communications') },
  { href: '/admin/properties', label: 'Property review', group: 'Supply', icon: ClipboardCheck, match: starts('/admin/properties') },
  { href: '/admin/places', label: 'Area guides', group: 'Supply', icon: MapPin, match: starts('/admin/places') },
  { href: '/admin/integrations/rayprop', label: 'Supply catalogue', group: 'Supply', icon: Layers, match: starts('/admin/integrations') },
  { href: '/admin/partners', label: 'Partner queue', group: 'People', icon: UserPlus, match: p => p === '/admin/partners' },
  { href: '/admin/partners/network', label: 'Partner network', group: 'People', icon: Network, match: starts('/admin/partners/network') },
  { href: '/admin/accounts', label: 'Accounts', group: 'People', icon: Users, match: starts('/admin/accounts') },
  { href: '/admin/guest-ids', label: 'Guest IDs', group: 'People', icon: IdCard, match: starts('/admin/guest-ids') },
  { href: '/admin/settlements', label: 'Ledger & caution', group: 'Records', icon: Scale, match: starts('/admin/settlements') },
  { href: '/admin/audit', label: 'Audit log', group: 'Records', icon: ScrollText, match: starts('/admin/audit') },
];

const GROUPS = ['Operations', 'Supply', 'People', 'Records'] as const;

/** Signed-in name and whether the account is an administrator. The nav stays empty until that is known. */
function useAdminIdentity() {
  const [state, setState] = useState<{ name: string; admin: boolean }>({ name: '', admin: false });
  useEffect(() => {
    const db = getBrowserSupabase();
    if (!db) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: session } = await db.auth.getSession();
        const user = session.session?.user;
        if (!user) return;
        const { data } = await db.from('profiles').select('full_name,role').eq('id', user.id).maybeSingle();
        if (!cancelled) setState({ name: String(data?.full_name || '').trim(), admin: data?.role === 'admin' });
      } catch {
        /* keep defaults */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

export function AdminDeskFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/admin';
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuRef = useRef<HTMLElement | null>(null);
  useModalFocus(menuRef, menuOpen, () => setMenuOpen(false));
  const { name, admin } = useAdminIdentity();
  const current = items.find(item => item.match(pathname));
  const initials = initialsOf(name);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(value => !value);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const paletteItems: PaletteItem[] = [
    ...(admin ? items.map(item => ({ label: item.label, hint: item.group, href: item.href })) : []),
    { label: 'Open HAMLET marketplace', hint: 'Opens in a new tab', href: '/stays', external: true },
  ];

  return (
    <div className="hm-partner-desk hm-partner-desk-frame hm-admin-desk">
      <header className="pd-mobilebar">
        <Link className="pd-brand" href="/admin">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET <span className="pd-brand-sub">Admin<span className="hm-sr-only"> home</span></span></span>
        </Link>
        <button className="pd-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="pd-navigation" onClick={() => setMenuOpen(value => !value)}>
          <span className="pd-menu-icon" aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </header>
      <button className={`pd-scrim${menuOpen ? ' is-open' : ''}`} type="button" aria-label="Close navigation menu" tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside ref={menuRef} tabIndex={-1} id="pd-navigation" className={`pd-sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Administrator navigation">
        <Link className="pd-brand pd-desktop-brand" href="/admin">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET <span className="pd-brand-sub">Admin<span className="hm-sr-only"> home</span></span></span>
        </Link>
        <div className="pd-identity">
          <span className="pd-avatar" aria-hidden="true">{initials}</span>
          <span className="pd-identity-text">
            <b>{name || 'Operations console'}</b>
            <small>Administrator</small>
          </span>
        </div>
        {admin && (
          <nav className="pd-nav" aria-label="Admin workspace">
            {GROUPS.map(group => (
              <div className="pd-nav-group" key={group}>
                <p className="pd-nav-group-label">{group}</p>
                {items.filter(item => item.group === group).map(item => (
                  <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} aria-current={item.match(pathname) ? 'page' : undefined}>
                    <item.icon size={18} strokeWidth={1.8} aria-hidden="true" />{item.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        )}
        <div className="pd-sidebar-bottom">
          <p>Run it calmly.</p>
          <Link href="/partners">Open Partner Desk</Link>
        </div>
      </aside>
      <div className="pd-content">
        <header className="pd-topbar">
          <nav className="pd-crumbs" aria-label="Breadcrumb">
            <Link href="/admin">Admin console</Link>
            {current && <><span aria-hidden="true">/</span><b>{current.label}</b></>}
          </nav>
          <div className="pd-topbar-actions">
            <button type="button" className="pd-search" onClick={() => setPaletteOpen(true)}>
              <span>Search the console</span>
              <kbd aria-hidden="true">Ctrl K</kbd>
            </button>
            <a className="pd-topbar-link" href="/stays" target="_blank" rel="noopener noreferrer">Marketplace ↗</a>
            <span className="pd-avatar pd-avatar-top" aria-hidden="true">{initials}</span>
          </div>
        </header>
        {children}
      </div>
      <DeskPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} />
    </div>
  );
}
