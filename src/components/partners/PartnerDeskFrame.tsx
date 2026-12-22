'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChartNoAxesColumn, Handshake, House, Inbox, Share2, UserRound, Wallet } from 'lucide-react';
import { HamletMark } from '@/components/Logo';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { useModalFocus } from '@/components/site/use-modal-focus';
import { BOOKINGS_CHANGED } from './useBookingReplies';

const items = [
  { href: '/partners', label: 'Overview', group: 'Day to day', icon: House, match: (p: string) => p === '/partners' },
  { href: '/partners/bookings', label: 'Booking requests', group: 'Day to day', icon: Inbox, match: (p: string) => p.startsWith('/partners/bookings') },
  { href: '/partners/availability', label: 'Calendar', group: 'Day to day', icon: CalendarDays, match: (p: string) => p.startsWith('/partners/availability') },
  { href: '/partners/marketing', label: 'Share & Studio', group: 'Grow', icon: Share2, match: (p: string) => p.startsWith('/partners/marketing') },
  { href: '/partners/analytics', label: 'Performance', group: 'Grow', icon: ChartNoAxesColumn, match: (p: string) => p.startsWith('/partners/analytics') },
  { href: '/partners/deals', label: 'Owner-agent deals', group: 'Grow', icon: Handshake, match: (p: string) => p.startsWith('/partners/deals') },
  { href: '/partners/earnings', label: 'Earnings & referrals', group: 'Grow', icon: Wallet, match: (p: string) => p.startsWith('/partners/earnings') },
  { href: '/partners/profile', label: 'Profile & payout', group: 'Account', icon: UserRound, match: (p: string) => p.startsWith('/partners/profile') },
];

const workspacePrefixes = ['/partners/marketing', '/partners/analytics', '/partners/bookings', '/partners/availability', '/partners/deals', '/partners/earnings', '/partners/profile'];


type Identity = { name: string; stays: number | null; pending: number };

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'H';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Name, listing count and waiting requests for the signed-in partner. Failures leave the defaults in place. */
function usePartnerIdentity(enabled: boolean): Identity {
  const [identity, setIdentity] = useState<Identity>({ name: '', stays: null, pending: 0 });
  useEffect(() => {
    if (!enabled) return;
    const db = getBrowserSupabase();
    if (!db) return;
    let cancelled = false;
    const load = async () => {
      try {
        const { data: session } = await db.auth.getSession();
        const user = session.session?.user;
        if (!user) return;
        const [profile, props, pending] = await Promise.all([
          db.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
          db.from('properties').select('id', { count: 'exact', head: true }),
          db
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            // New requests, and guests asking for more time while their hold is still running.
            .or(`status.in.(requested,checking),and(status.eq.awaiting_payment,payment_extension_status.eq.requested,payment_deadline.gt.${new Date().toISOString()})`),
        ]);
        if (cancelled) return;
        setIdentity({
          name: String(profile.data?.full_name || '').trim(),
          stays: props.error ? null : props.count ?? 0,
          pending: pending.error ? 0 : pending.count ?? 0,
        });
      } catch {
        /* keep defaults */
      }
    };
    void load();
    const onChange = () => void load();
    window.addEventListener(BOOKINGS_CHANGED, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(BOOKINGS_CHANGED, onChange);
    };
  }, [enabled]);
  return identity;
}

export type PaletteItem = { label: string; hint: string; href: string; external?: boolean };

export function DeskPalette({ open, onClose, items }: { open: boolean; onClose: () => void; items: PaletteItem[] }) {
  return open ? <PaletteBody onClose={onClose} items={items} /> : null;
}

// Mounted only while open, so its search text and highlight start fresh each time.
function PaletteBody({ onClose, items }: { onClose: () => void; items: PaletteItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const panel = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  useModalFocus(panel, true, onClose, field);
  const matches = items.filter(item => `${item.label} ${item.hint}`.toLowerCase().includes(query.trim().toLowerCase()));

  const run = (item: PaletteItem) => {
    onClose();
    if (item.external) window.open(item.href, '_blank', 'noopener');
    else router.push(item.href);
  };

  return (
    <div className="pd-palette-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div ref={panel} tabIndex={-1} className="pd-palette" role="dialog" aria-modal="true" aria-label="Search pages">
        <input
          ref={field}
          aria-label="Search pages and stays"
          className="pd-palette-input"
          placeholder="Search the desk"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive(value => Math.min(value + 1, Math.max(matches.length - 1, 0)));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive(value => Math.max(value - 1, 0));
            } else if (event.key === 'Enter' && matches[active]) {
              event.preventDefault();
              run(matches[active]);
            }
          }}
        />
        <ul className="pd-palette-list">
          {matches.length === 0 && <li className="pd-palette-empty">Nothing matches &ldquo;{query}&rdquo;.</li>}
          {matches.map((item, index) => (
            <li key={item.href + item.label}>
              <button type="button" className={index === active ? 'is-active' : undefined} onMouseEnter={() => setActive(index)} onClick={() => run(item)}>
                <span>{item.label}</span>
                <small>{item.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function PartnerDeskFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/partners';
  const [menuOpen, setMenuOpen] = useState(false);
  const isWorkspace = pathname === '/partners' || workspacePrefixes.some(path => pathname.startsWith(path));
  const identity = usePartnerIdentity(isWorkspace);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuRef = useRef<HTMLElement | null>(null);
  useModalFocus(menuRef, menuOpen, () => setMenuOpen(false));
  const current = items.find(item => item.match(pathname));
  const initials = initialsOf(identity.name);

  useEffect(() => {
    if (!isWorkspace) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(value => !value);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isWorkspace]);

  const paletteItems: PaletteItem[] = [
    ...items.map(item => ({ label: item.label, hint: item.group, href: item.href })),
    { label: 'Add a listing', hint: 'Action', href: '/partners/properties/new' },
    { label: 'Open HAMLET marketplace', hint: 'Opens in a new tab', href: '/stays', external: true },
  ];


  if (!isWorkspace) return <div className="hm-partner-desk">{children}</div>;

  return (
    <div className="hm-partner-desk hm-partner-desk-frame">
      <header className="pd-mobilebar">
        <Link className="pd-brand" href="/partners">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET <span className="pd-brand-sub">Partner desk<span className="hm-sr-only"> home</span></span></span>
        </Link>
        <button className="pd-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="pd-navigation" onClick={() => setMenuOpen(value => !value)}>
          <span className="pd-menu-icon" aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </header>
      <button className={`pd-scrim${menuOpen ? ' is-open' : ''}`} type="button" aria-label="Close navigation menu" tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside ref={menuRef} tabIndex={-1} id="pd-navigation" className={`pd-sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Partner Desk">
        <Link className="pd-brand pd-desktop-brand" href="/partners">
          <HamletMark size={38} light />
          <span className="pd-brand-wordmark">HAMLET <span className="pd-brand-sub">Partner desk<span className="hm-sr-only"> home</span></span></span>
        </Link>
        <Link className="pd-identity" href="/partners/profile">
          <span className="pd-avatar" aria-hidden="true">{initials}</span>
          <span className="pd-identity-text">
            <b>{identity.name || 'Your partner desk'}</b>
            <small>Partner{identity.stays !== null ? ` · ${identity.stays} ${identity.stays === 1 ? 'stay' : 'stays'}` : ''}<span className="hm-sr-only">, your profile and payout</span></small>
          </span>
        </Link>
        <nav className="pd-nav" aria-label="Partner workspace">
          {(['Day to day', 'Grow', 'Account'] as const).map(group => (
            <div className="pd-nav-group" key={group}>
              <p className="pd-nav-group-label">{group}</p>
              {items.filter(item => item.group === group).map(item => {
                const active = item.match(pathname);
                return <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} aria-current={active ? 'page' : undefined}>
                  <item.icon size={18} strokeWidth={1.8} aria-hidden="true" />{item.label}
                  {item.href === '/partners/bookings' && identity.pending > 0 && <span className="pd-nav-count">{identity.pending}<span className="hm-sr-only"> waiting</span></span>}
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
      <div className="pd-content">
        <header className="pd-topbar">
          <nav className="pd-crumbs" aria-label="Breadcrumb">
            <Link href="/partners">Partner desk</Link>
            {current && current.href !== '/partners' && (<><span aria-hidden="true">/</span><b>{current.label}</b></>)}
            {current && current.href === '/partners' && (<><span aria-hidden="true">/</span><b>Overview</b></>)}
          </nav>
          <div className="pd-topbar-actions">
            <button type="button" className="pd-search" onClick={() => setPaletteOpen(true)}>
              <span>Search the desk</span>
              <kbd aria-hidden="true">Ctrl K</kbd>
            </button>
            <a className="pd-topbar-link" href="/stays" target="_blank" rel="noopener noreferrer">Marketplace ↗</a>
            <Link className="pd-bell" href="/partners/bookings" aria-label={identity.pending > 0 ? `${identity.pending} booking ${identity.pending === 1 ? 'request needs' : 'requests need'} your reply` : 'Booking requests'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
              {identity.pending > 0 && <i className="pd-bell-dot" aria-hidden="true" />}
            </Link>
            <Link className="pd-avatar pd-avatar-top" href="/partners/profile" aria-label={`${initials}, profile and payout`}>{initials}</Link>
          </div>
        </header>
        {children}
      </div>
      <DeskPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} />
    </div>
  );
}
