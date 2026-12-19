'use client';

import { CookieSettingsButton } from '@/components/site/AnalyticsConsent';
import { HamletMark } from '@/components/Logo';
import { HoverImage } from '@/components/ui/motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  X,
  User,
  LogOut,
  Building2,
  ShieldCheck,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Images,
  Sparkles,
  Send,
  LayoutDashboard,
  Instagram,
} from 'lucide-react';
import {
  CurrencyProvider,
  useCurrency,
  type DisplayCurrency,
} from '@/lib/currency';
import { isMainlandArea } from '@/lib/areas';
import { resolveLegacyHashRoute } from '@/lib/authRedirect';
import {
  formatAccommodationLabel,
  formatBedroomCountLabel,
  getStayTrustStatus,
  getValidPublicGuestNightlyNgn,
} from '@/lib/discovery';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { loadBrowserSupabase, whenIdleUnlessSignedIn, whenVisitorActs } from '@/lib/browser-supabase-lazy';
import type { ExchangeRateConfig } from '@/lib/types';
import { formatCompactNaira, formatNaira } from '@/lib/pricing';
import { stayPath } from '@/lib/stayRoutes';

const HAMLET_WHATSAPP_NUMBER = '2348104363712';

function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M16.02 2.67A13.27 13.27 0 0 0 4.63 22.76L2.8 29.33l6.73-1.76A13.27 13.27 0 1 0 16.02 2.67Zm0 24.1c-2.05 0-4.06-.55-5.82-1.6l-.42-.25-3.99 1.04 1.06-3.88-.27-.43a10.55 10.55 0 1 1 9.44 5.12Zm5.8-7.9c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1.01 1.24-.18.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.56-.94-.83-1.57-1.86-1.75-2.18-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.18.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55l-.61-.01c-.21 0-.56.08-.85.4-.29.32-1.11 1.08-1.11 2.63s1.14 3.05 1.3 3.26c.16.21 2.24 3.42 5.43 4.8.76.33 1.35.53 1.81.68.76.24 1.45.21 2 .13.61-.09 1.88-.77 2.14-1.51.26-.74.26-1.37.18-1.51-.08-.13-.29-.21-.61-.37Z" />
    </svg>
  );
}
const HAMLET_WHATSAPP_URL = (message: string) =>
  `https://wa.me/${HAMLET_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;


interface SessionSummary {
  userId: string;
  email: string;
  fullName: string;
  role: 'guest' | 'partner' | 'admin';
}

interface NextHoratioContextValue {
  isOpen: boolean;
  openHoratio: (prompt?: string) => void;
  closeHoratio: () => void;
}

const NextHoratioContext = createContext<NextHoratioContextValue>({
  isOpen: false,
  openHoratio: () => {},
  closeHoratio: () => {},
});

export function useNextHoratio() {
  return useContext(NextHoratioContext);
}

interface HoratioMessage {
  id: string;
  role: 'user' | 'horatio';
  text: string;
  links?: Array<{ label: string; href: string }>;
}

const HORATIO_SUGGESTIONS = [
  'Compare Lagos Mainland vs Island areas',
  'How do stay prices and caution deposits work?',
  'When do I pay for a booking?',
  'How do I list or partner on HAMLET?',
] as const;

function buildHoratioReply(rawQuery: string, currency: DisplayCurrency): Omit<HoratioMessage, 'id' | 'role'> {
  const q = rawQuery.trim().toLowerCase();

  if (q.includes('mainland') || q.includes('yaba') || q.includes('surulere') || q.includes('shomolu') || q.includes('ikeja') || q.includes('island') || q.includes('lekki') || q.includes('ikate') || q.includes('ikoyi') || q.includes('area')) {
    return {
      text: 'Lagos Mainland covers Yaba, Surulere, Shomolu, Gbagada, Maryland, and Ikeja GRA. Lagos Island & Lekki covers Victoria Island, Ikoyi, Lekki Phase 1, Ikate, Oniru, and Ajah.',
      links: [
        { label: 'Lagos Mainland shortlets', href: '/stays?area=Lagos+Mainland' },
        { label: 'Lagos Island shortlets', href: '/stays?side=island' },
        { label: 'Lagos guide', href: '/lagos' },
      ],
    };
  }

  if (q.includes('price') || q.includes('fee') || q.includes('usd') || q.includes('gbp') || q.includes('dollar') || q.includes('pound') || q.includes('caution') || q.includes('deposit') || q.includes('₦') || q.includes('currency')) {
    return {
      text: `Prices display in ${currency}. NGN stay rates include our 20% guest service fee upfront. USD, GBP and EUR amounts are display-only equivalents with no exchange-rate markup, and payment is charged in NGN via Paystack. Caution deposits are itemised separately without markup.`,
      links: [
        { label: 'Explore shortlets', href: '/stays' },
        { label: 'Pricing & legal terms', href: '/legal' },
      ],
    };
  }

  if (q.includes('partner') || q.includes('owner') || q.includes('list') || q.includes('agent') || q.includes('commission')) {
    return {
      text: "HAMLET provides property owners with access to listing, visibility, booking and property management services. Applicable service fees, verification charges, storage limits and optional paid services will be communicated transparently under HAMLET's current pricing and service policies.",
      links: [
        { label: 'Apply as a partner', href: '/partners/apply' },
        { label: 'Partner workspace', href: '/partners' },
      ],
    };
  }

  if (q.includes('pay') || q.includes('paystack') || q.includes('confirm') || q.includes('cancel') || q.includes('hold')) {
    return {
      text: 'No charge is taken on request. Once the host confirms, you have 2 hours to pay through Paystack in My Bookings.',
      links: [
        { label: 'How HAMLET works', href: '/how-it-works' },
        { label: 'My bookings', href: '/account/bookings' },
      ],
    };
  }

  return {
    text: 'Ask about Lagos neighbourhoods, property verification, pricing, the 2-hour payment window, or listing a property.',
    links: [
      { label: 'Explore shortlets', href: '/stays' },
      { label: 'Verification & safety', href: '/safety' },
      { label: 'FAQs', href: '/faqs' },
    ],
  };
}

function NextHoratioDrawer({
  open,
  onClose,
  initialPrompt,
  onClearInitialPrompt,
}: {
  open: boolean;
  onClose: () => void;
  initialPrompt: string | null;
  onClearInitialPrompt: () => void;
}) {
  const { currency } = useCurrency();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<HoratioMessage[]>([]);

  const ask = useCallback(
    (question: string) => {
      const clean = question.trim();
      if (!clean) return;
      const reply = buildHoratioReply(clean, currency);
      setMessages(prev => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: clean },
        { id: `h-${Date.now() + 1}`, role: 'horatio', ...reply },
      ]);
    },
    [currency],
  );

  useEffect(() => {
    if (!open || !initialPrompt) return;
    const timer = window.setTimeout(() => {
      ask(initialPrompt);
      onClearInitialPrompt();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, initialPrompt, ask, onClearInitialPrompt]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim()) return;
    ask(input);
    setInput('');
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Horatio — HAMLET Lagos concierge"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 backdrop-blur-xs sm:items-stretch sm:justify-end"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-paper shadow-2xl sm:h-dvh sm:max-h-dvh sm:max-w-md sm:rounded-none">
        <div className="flex items-center justify-between gap-3 border-b border-ink-800 bg-ink-950 px-5 py-4 text-paper">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brass-500/20 text-brass-300">
              <Sparkles className="h-4 w-4 shrink-0" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Horatio</h2>
              <p className="text-[11px] font-medium text-ink-300">
                Shortlets, pricing &amp; booking guide
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Horatio"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
          >
            <X className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-5">
          <div className="rounded-2xl border border-ink-100 bg-white p-4 text-xs leading-relaxed text-ink-700 shadow-2xs">
            <p className="font-bold text-ink-900">Quick questions</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {HORATIO_SUGGESTIONS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => ask(prompt)}
                  className="cursor-pointer rounded-full border border-ink-200 bg-paper px-3 py-1.5 text-left text-[11px] font-bold text-ink-800 transition hover:border-ink-900 hover:bg-ink-900 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {messages.map(msg => (
            <div
              key={msg.id}
              className={`rounded-2xl p-4 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-8 bg-ink-900 font-semibold text-white'
                  : 'mr-4 border border-ink-100 bg-white text-ink-800 shadow-2xs'
              }`}
            >
              <p className="m-0">{msg.text}</p>
              {msg.links && msg.links.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {msg.links.map(link => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 rounded-full border border-brass-400/60 bg-brass-200/30 px-3 py-1 text-[11px] font-extrabold text-ink-900 hover:bg-brass-300/50"
                    >
                      {link.label} <ArrowRight className="h-3 w-3 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={onSubmit}
          className="flex items-center gap-2 border-t border-ink-100 bg-white p-3.5"
        >
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Ask Horatio about Lagos shortlets…"
            aria-label="Ask Horatio a question"
            className="min-h-[44px] flex-1 rounded-full border border-ink-200 bg-paper/60 px-4 text-xs font-semibold text-ink-900 placeholder-ink-400 focus:border-ink-900 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Send question"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink-900 text-white transition hover:bg-ink-800"
          >
            <Send className="h-4 w-4 shrink-0" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function SiteProviders({ children }: { children: ReactNode }) {
  const [rates, setRates] = useState<ExchangeRateConfig[] | undefined>(undefined);
  const [horatioOpen, setHoratioOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null);

  useEffect(() => {
    const syncLegacyHash = () => {
      if (typeof window === 'undefined') return;
      const target = resolveLegacyHashRoute(window.location.hash, window.location.pathname);
      if (target) {
        window.location.replace(target);
      }
    };
    syncLegacyHash();
    window.addEventListener('hashchange', syncLegacyHash);
    return () => {
      window.removeEventListener('hashchange', syncLegacyHash);
    };
  }, []);

  useEffect(() => {
    let active = true;
    // Exchange rates only matter for foreign-currency display, so they load once the visitor starts using the page.
    const cancel = whenVisitorActs(() => {
      void (async () => {
        const [{ loadActiveExchangeRates }, db] = await Promise.all([import('@/lib/next-supabase'), loadBrowserSupabase()]);
        const loaded = await loadActiveExchangeRates(db);
        if (active && loaded.length > 0) setRates(loaded);
      })();
    });
    return () => {
      active = false;
      cancel();
    };
  }, []);

  const openHoratio = useCallback((prompt?: string) => {
    if (prompt) setInitialPrompt(prompt);
    setHoratioOpen(true);
  }, []);

  const closeHoratio = useCallback(() => {
    setHoratioOpen(false);
  }, []);

  const horatioCtx = useMemo(
    () => ({ isOpen: horatioOpen, openHoratio, closeHoratio }),
    [horatioOpen, openHoratio, closeHoratio],
  );

  return (
    <CurrencyProvider exchangeRates={rates}>
      <NextHoratioContext.Provider value={horatioCtx}>
        {children}
          <NextHoratioDrawer
          open={horatioOpen}
          onClose={closeHoratio}
          initialPrompt={initialPrompt}
          onClearInitialPrompt={() => setInitialPrompt(null)}
        />
      </NextHoratioContext.Provider>
    </CurrencyProvider>
  );
}

/**
 * Guest-facing currency switching UI has been intentionally removed so stay
 * prices automatically adapt to the visitor's detected currency.
 */
export function NextCurrencySwitcher(_props?: {
  compact?: boolean;
  variant?: 'light' | 'dark';
}) {
  void _props;
  return null;
}

const PRIMARY_NAV = [
  { href: '/stays', label: 'Explore shortlets' },
  { href: '/lagos', label: 'Lagos guide' },
  { href: '/blog', label: 'Blog' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/safety', label: 'Safety' },
  { href: '/faqs', label: 'FAQs' },
] as const;

export function SiteHeader() {
  const pathname = usePathname() || '/';
  const { openHoratio } = useNextHoratio();
  const [drawerOpenPath, setDrawerOpenPath] = useState<string | null>(null);
  const drawerOpen = drawerOpenPath === pathname;
  const setDrawerOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(drawerOpen) : open;
    setDrawerOpenPath(next ? pathname : null);
  };
  const [session, setSession] = useState<SessionSummary | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow =
      typeof document !== 'undefined' ? document.body.style.overflow : '';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }
    // Dialog behaviour: page behind is inert, focus moves in, Tab stays inside, Esc closes.
    const drawer = drawerRef.current;
    const background: HTMLElement[] = [];
    for (let node: HTMLElement | null = drawer; node && node !== document.body; node = node.parentElement) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      for (const sibling of Array.from(parent.children)) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.hasAttribute('inert')) background.push(sibling);
      }
    }
    background.forEach(node => node.setAttribute('inert', ''));
    const toggle = menuButtonRef.current;
    const focusables = () =>
      drawer
        ? (Array.from(drawer.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')) as HTMLElement[]).filter(
            node => node.offsetParent !== null,
          )
        : [];
    window.requestAnimationFrame(() => focusables()[1]?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpenPath(null);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = previousOverflow;
      }
      background.forEach(node => node.removeAttribute('inert'));
      window.removeEventListener('keydown', onKeyDown);
      toggle?.focus();
    };
  }, [drawerOpen]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function syncUser(db: NonNullable<Awaited<ReturnType<typeof loadBrowserSupabase>>>) {
      const { data } = await db.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        if (active) setSession(null);
        return;
      }
      const [{ data: profile }, { data: membership }] = await Promise.all([
        db.from('profiles').select('full_name,role,account_status').eq('id', user.id).maybeSingle(),
        db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
      ]);
      if (!active) return;
      const role =
        profile?.role === 'admin' ? 'admin' :
        (profile?.role === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
      setSession({
        userId: user.id,
        email: user.email || '',
        fullName:
          (profile?.full_name as string | undefined) ||
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split('@')[0] ||
          'Account',
        role,
      });
    }

    // Visitors with a saved sign-in are checked straight away; everyone else when the browser is idle, so the
    // Supabase client does not compete with hydration.
    const cancel = whenIdleUnlessSignedIn(() => {
      void (async () => {
        const db = await loadBrowserSupabase();
        if (!db || !active) return;
        void syncUser(db);
        const { data: sub } = db.auth.onAuthStateChange(() => {
          void syncUser(db);
        });
        unsubscribe = () => sub.subscription.unsubscribe();
        if (!active) unsubscribe();
      })();
    });
    return () => {
      active = false;
      cancel();
      unsubscribe?.();
    };
  }, []);

  async function handleSignOut() {
    const db = await loadBrowserSupabase();
    if (db) {
      await db.auth.signOut();
    }
    setSession(null);
    setDrawerOpen(false);
    window.location.assign('/');
  }

  const workspaceHref =
    session?.role === 'admin'
      ? '/admin'
      : session?.role === 'partner'
        ? '/partners'
        : '/account';

  const workspaceLabel =
    session?.role === 'admin'
      ? 'Admin console'
      : session?.role === 'partner'
        ? 'Partner workspace'
        : 'My account';

  const mobileGuestNav = [
    { href: '/stays', label: 'Explore shortlets' },
    { href: '/lagos', label: 'Lagos guide' },
    { href: '/blog', label: 'Blog' },
    { href: '/how-it-works', label: 'How it works' },
    { href: '/safety', label: 'Safety' },
    { href: '/faqs', label: 'FAQs' },
  ] as const;

  const mobileHostAndAboutNav = [
    // Partners and admins already have a workspace; "Partner with us" is noise for them.
    ...(session && session.role !== 'guest' ? [] : [{ href: '/partners/apply', label: 'Partner with us' }]),
    { href: '/about', label: 'About HAMLET' },
  ];

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const WorkspaceIcon = session?.role === 'admin' ? ShieldCheck : session?.role === 'partner' ? Building2 : User;

  return (
    <header className="hm-header">
      <div className="hm-shell hm-header-inner">
        <Link href="/" aria-label="HAMLET.REST home" className="hm-wordmark">
          <HamletMark size={38} />
            <span className="hm-wordmark-lockup">
              <span>HAMLET</span>
              {pathname.startsWith('/partners') && <small>PARTNER DESK</small>}
            </span>
        </Link>

        <nav aria-label="Primary navigation" className="hm-header-nav">
          {PRIMARY_NAV.map(item => (
            <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hm-header-actions">
          <button type="button" onClick={() => openHoratio()} aria-label="Ask Horatio — HAMLET assistant" className="hm-header-pill">
            <Sparkles size={14} aria-hidden="true" />
            <span>Horatio</span>
          </button>

          {(!session || session.role === 'guest') && (
            <Link href="/partners/apply" className="hm-header-pill hm-header-pill-wide">
              <LayoutDashboard size={14} aria-hidden="true" />
              <span>Partner with us</span>
            </Link>
          )}

          {session ? (
            <>
              <Link href={workspaceHref} className="hm-header-pill hm-header-pill-strong">
                <WorkspaceIcon size={14} aria-hidden="true" />
                <span>{workspaceLabel}</span>
              </Link>
              <button type="button" onClick={() => void handleSignOut()} aria-label="Sign out" title="Sign out" className="hm-header-icon">
                <LogOut size={15} aria-hidden="true" />
              </button>
            </>
          ) : (
            <Link href="/signin" className="hm-btn hm-btn-lime hm-btn-sm">
              Sign in
            </Link>
          )}
        </div>

        <button
          type="button"
          ref={menuButtonRef}
          onClick={() => setDrawerOpen(prev => !prev)}
          aria-expanded={drawerOpen}
          aria-controls={drawerOpen ? 'hamlet-mobile-drawer' : undefined}
          aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="hm-header-icon hm-header-menu"
        >
          {drawerOpen ? (
            <X size={20} aria-hidden="true" />
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 8h16M4 16h16" />
            </svg>
          )}
        </button>
      </div>

      {drawerOpen && (
        <div ref={drawerRef} className="hm-drawer" role="dialog" aria-modal="true" aria-label="Menu">
          <nav id="hamlet-mobile-drawer" aria-label="Mobile navigation" className="hm-drawer-inner">
            <div className="hm-drawer-top">
              <Link href="/" onClick={() => setDrawerOpen(false)} aria-label="HAMLET.REST home" className="hm-wordmark">
                <HamletMark size={38} />
                <span className="hm-wordmark-lockup">
                  <span>HAMLET</span>
                  {pathname.startsWith('/partners') && <small>PARTNER DESK</small>}
                </span>
              </Link>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation menu" className="hm-header-icon">
                <X size={18} aria-hidden="true" />
              </button>
            </div>


            <p className="hm-label">For guests</p>
            <div className="hm-drawer-list">
              {mobileGuestNav.map(item => (
                <Link key={item.href} href={item.href} onClick={() => setDrawerOpen(false)} aria-current={isActive(item.href) ? 'page' : undefined}>
                  {item.label}
                  {isActive(item.href) ? <span className="hm-drawer-here">You&apos;re here</span> : <ArrowRight size={18} aria-hidden="true" />}
                </Link>
              ))}
            </div>

            <p className="hm-label">For hosts &amp; about</p>
            <div className="hm-drawer-list">
              {mobileHostAndAboutNav.map(item => (
                <Link key={item.href} href={item.href} onClick={() => setDrawerOpen(false)} aria-current={isActive(item.href) ? 'page' : undefined}>
                  {item.label}
                  {isActive(item.href) ? <span className="hm-drawer-here">You&apos;re here</span> : <ArrowRight size={18} aria-hidden="true" />}
                </Link>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                openHoratio();
              }}
              className="hm-drawer-horatio"
            >
              <span>Ask Horatio — HAMLET assistant</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>

            <a
              href={HAMLET_WHATSAPP_URL('Hello HAMLET, I need help.')}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setDrawerOpen(false)}
              className="hm-drawer-horatio"
            >
              <span className="inline-flex items-center gap-2"><WhatsAppIcon size={17} /> WhatsApp the HAMLET team</span>
              <ArrowRight size={18} aria-hidden="true" />
            </a>

            <div className="hm-drawer-actions">
              {session ? (
                <>
                  <p className="hm-drawer-signed">Signed in as {session.email}</p>
                  <Link href={workspaceHref} onClick={() => setDrawerOpen(false)} className="hm-btn hm-btn-lime hm-btn-block">
                    {workspaceLabel}
                  </Link>
                  <Link href="/account/bookings" onClick={() => setDrawerOpen(false)} className="hm-btn hm-btn-ghost hm-btn-block">
                    My bookings
                  </Link>
                  <button type="button" onClick={() => void handleSignOut()} className="hm-btn hm-btn-ghost hm-btn-block">
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/signin?mode=signup" onClick={() => setDrawerOpen(false)} className="hm-btn hm-btn-ghost hm-btn-block">
                    Create guest account
                  </Link>
                  <Link href="/signin" onClick={() => setDrawerOpen(false)} className="hm-btn hm-btn-lime hm-btn-block">
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

const FOOTER_LINK_GROUPS = [
  {
    id: 'explore',
    title: 'Explore Lagos',
    links: [
      { href: '/stays', label: 'All Lagos shortlets' },
      { href: '/stays?area=Lagos+Mainland', label: 'Lagos Mainland (Yaba, Shomolu, Surulere)' },
      { href: '/stays?area=Victoria+Island', label: 'Victoria Island & Ikoyi' },
      { href: '/stays?area=Lekki+Phase+1', label: 'Lekki Phase 1, Ikate & Oniru' },
      { href: '/lagos', label: 'Lagos neighbourhood guide' },
    ],
  },
  {
    id: 'trust',
    title: 'Trust & Support',
    links: [
      { href: '/how-it-works', label: 'How bookings work' },
      { href: '/safety', label: 'Verification & safety' },
      { href: '/about', label: 'About HAMLET' },
      { href: '/blog', label: 'Blog' },
      { href: '/faqs', label: 'FAQs' },
      { href: '/contact', label: 'Contact us' },
      { href: '/legal', label: 'Legal, privacy & NDPR' },
    ],
  },
  {
    id: 'accounts',
    title: 'Accounts & Partners',
    links: [
      { href: '/signin', label: 'Sign in / Create account' },
      { href: '/account', label: 'Guest account & bookings' },
      { href: '/account/issues', label: 'Report a booking issue' },
      { href: '/partners/apply', label: 'Apply as a partner' },
      { href: '/partners', label: 'Partner workspace' },
    ],
  },
] as const;

export function SiteFooter() {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  function toggleSection(sectionId: string) {
    setOpenSections(prev => ({ ...prev, [sectionId]: !prev[sectionId] }));
  }

  return (
    <footer className="hm-footer">
      <div className="hm-shell">
        <div className="hm-footer-grid">
          <div className="hm-footer-brand">
            <Link href="/" aria-label="HAMLET.REST home" className="hm-wordmark">
              <HamletMark size={30} />HAMLET
            </Link>
            <p>Your stay, sorted. Shortlet listings across Lagos Mainland and Lagos Island. Check each listing’s source and verification status before you request.</p>
            <p>
              Contact: <a href="mailto:hello@hamlet.rest">hello@hamlet.rest</a>
            </p>
            <div className="hm-footer-help mt-5 rounded-2xl border border-ink-800 bg-ink-950 p-4 shadow-lg">
              <p className="mb-1 text-sm font-bold text-white">How can HAMLET help?</p>
              <p className="mb-3 text-xs leading-relaxed text-white/70">Talk to our team about a stay, your shortlet business or becoming a HAMLET partner.</p>
              <div className="flex flex-col gap-2 text-sm font-semibold">
                <a className="inline-flex items-center gap-2 text-white hover:text-brass-300" href={HAMLET_WHATSAPP_URL('Hello HAMLET, I need help finding a shortlet or with an existing booking.')} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={15} /> Guest &amp; booking support
                </a>
                <a className="inline-flex items-center gap-2 text-white hover:text-brass-300" href={HAMLET_WHATSAPP_URL('Hello HAMLET, I own or manage a shortlet and would like to list or manage it on HAMLET.')} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={15} /> Owners &amp; property managers
                </a>
                <a className="inline-flex items-center gap-2 text-white hover:text-brass-300" href={HAMLET_WHATSAPP_URL('Hello HAMLET, I am a real estate or shortlet agent interested in joining the HAMLET partner network.')} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={15} /> Agents &amp; partners
                </a>
              </div>
            </div>
            <p><CookieSettingsButton className="hm-footer-cookie" /></p>
            <p className="hm-footer-social">
              <a href="https://www.instagram.com/hamletrest/" target="_blank" rel="me noopener noreferrer" aria-label="HAMLET on Instagram (opens in a new tab)">
                <Instagram size={20} aria-hidden="true" />
              </a>
              <a href="https://x.com/hamlet_rest" target="_blank" rel="me noopener noreferrer" aria-label="HAMLET on X (opens in a new tab)" className="hm-footer-x" style={{ fontSize: 19, fontWeight: 800, lineHeight: 1 }}>
                𝕏
              </a>
              <a href="https://www.tiktok.com/@hamlet.rest" target="_blank" rel="me noopener noreferrer" aria-label="HAMLET on TikTok (opens in a new tab)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                  <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                </svg>
              </a>
            </p>
          </div>

          {FOOTER_LINK_GROUPS.map(group => {
            const isOpen = Boolean(openSections[group.id]);
            const panelId = `footer-accordion-${group.id}`;
            return (
              <div key={group.id} className="hm-footer-group">
                <h2 className="hm-footer-heading">
                  <button type="button" onClick={() => toggleSection(group.id)} aria-expanded={isOpen} aria-controls={panelId}>
                    {group.title}
                    <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                  </button>
                  <span className="hm-footer-heading-static">{group.title}</span>
                </h2>
                <ul id={panelId} className="hm-footer-links" data-open={isOpen ? 'true' : undefined}>
                  {group.links.map(link => (
                    <li key={link.href}>
                      <Link href={link.href}>{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="hm-footer-bottom">
          <p>© {new Date().getFullYear()} HAMLET.REST · An Abundance Abodes product · Lagos, Nigeria.</p>
          <p>Bookings confirm only after partner acceptance and server-verified payment.</p>
        </div>
      </div>
    </footer>
  );
}

/**
 * Currency-aware nightly price formatted from owner's listed rate B via `getValidGuestNightlyNgn`
 * (`src/lib/discovery.ts` + `src/lib/pricing.ts`). Never displays a misleading ₦0 price.
 */
export function StayNightlyPrice({
  guestNightlyNgn,
  className = '',
  withFeesNote = false,
  compact = false,
}: {
  guestNightlyNgn: number;
  className?: string;
  /** Cards: just the amount (and the naira figure underneath when another currency is active), no notes. */
  compact?: boolean;
  /** Append "· fees included" when the surrounding card does not already say it. */
  withFeesNote?: boolean;
}) {
  const { formatPrice, currency, activeRateIsAvailable } = useCurrency();
  const domesticNightly = getValidPublicGuestNightlyNgn(guestNightlyNgn);

  if (domesticNightly === null) {
    return (
      <span className={`text-xs font-semibold text-ink-500 ${className}`}>
        Price unavailable
      </span>
    );
  }

  if (compact) {
    return (
      <span className={className}>
        <strong className="hm-money">
          {currency === 'NGN' ? formatCompactNaira(domesticNightly) : formatPrice(domesticNightly, { roundWhole: true })}
        </strong>
        {currency !== 'NGN' && activeRateIsAvailable ? (
          <span className="hm-naira-ref">{formatNaira(domesticNightly)}</span>
        ) : null}
      </span>
    );
  }

  return (
    <span className={className}>
      <strong className="hm-money text-lg font-extrabold text-ink-900">
        {currency === 'NGN' ? formatCompactNaira(domesticNightly) : formatPrice(domesticNightly, { roundWhole: true })}
      </strong>{' '}
      <span className="text-xs font-medium text-ink-500">
        / night{withFeesNote ? ' · fees included' : ''}
      </span>
      {currency !== 'NGN' && activeRateIsAvailable ? (
        <span className="hm-naira-ref">{formatNaira(domesticNightly)} / night in naira</span>
      ) : null}
    </span>
  );
}

export function StayListingCard({
  stay,
  querySuffix = '',
  photoCount,
}: {
  stay: PublicStayRecord;
  querySuffix?: string;
  /** Size of the stay's full gallery, when `stay.image_urls` only holds the cover. */
  photoCount?: number;
}) {
  const validImages = useMemo(
    () => (stay.image_urls ?? []).map(url => url.trim()).filter(Boolean),
    [stay.image_urls],
  );
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  // The card shows the cover photo only. If it fails to load, fall back to the next photo.
  const coverPhoto = validImages.find(url => !failedUrls[url]) || '';
  const totalPhotos = Math.max(photoCount ?? 0, validImages.length);

  const trust = getStayTrustStatus(stay);
  const locationText = (stay.area || '').trim() || 'Location pending';
  const corridor = stay.area ? (isMainlandArea(stay.area) ? 'Mainland' : 'Island') : null;
  const accommodationLabel = formatAccommodationLabel(stay.property_type, stay.bedrooms);
  const bedroomLabel = formatBedroomCountLabel(stay.bedrooms, stay.property_type);
  const amenities = (stay.amenities ?? []).filter(Boolean);
  const visibleAmenities = amenities.slice(0, 3);
  const extraAmenitiesCount = Math.max(0, amenities.length - visibleAmenities.length);
  const detailHref = `${stayPath(stay)}${querySuffix}`;

  const facts = [
    bedroomLabel,
    typeof stay.bathrooms === 'number' && stay.bathrooms > 0 ? `${stay.bathrooms} ${stay.bathrooms === 1 ? 'bath' : 'baths'}` : null,
    typeof stay.capacity === 'number' && stay.capacity > 0 ? `Up to ${stay.capacity} ${stay.capacity === 1 ? 'guest' : 'guests'}` : null,
  ].filter(Boolean).join(', ');

  return (
    <article className="hl-card" data-hamlet-reveal>
      <div className="hl-photo">
        <Link
          href={detailHref}
          aria-label={totalPhotos > 1 ? `View all ${totalPhotos} photos of ${stay.title} in ${locationText}` : `View ${stay.title} in ${locationText}`}
          className="hl-photo-link"
        >
          {coverPhoto ? (
            <HoverImage>
              <img
                src={coverPhoto}
                alt={`${stay.title} in ${locationText}`}
                loading="lazy"
                decoding="async"
                className="hl-cover"
                onError={() => setFailedUrls(prev => ({ ...prev, [coverPhoto]: true }))}
              />
            </HoverImage>
          ) : (
            <span className="hl-photo-empty">Photo coming soon</span>
          )}
          {coverPhoto && totalPhotos > 1 ? (
            <span className="hl-view-all" aria-hidden="true">
              <Images size={14} aria-hidden="true" /> View all {totalPhotos} photos
            </span>
          ) : null}
        </Link>
        <span className="hl-badge">
          {trust.verified ? <BadgeCheck size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
          {trust.badge}
        </span>
      </div>
      <Link href={detailHref} className="hl-body">
        <p className="hl-where">{locationText}{corridor && !locationText.toLowerCase().includes(corridor.toLowerCase()) ? `, ${corridor}` : ''}<span> · {accommodationLabel}</span></p>
        <h3 className="hl-title">{stay.title}</h3>
        <p className="hl-facts">{facts}{visibleAmenities.length ? ` · ${visibleAmenities.join(', ')}${extraAmenitiesCount > 0 ? ` +${extraAmenitiesCount}` : ''}` : ''}</p>
        <p className="hl-when">
          {stay.first_available_date ? `From ${stay.first_available_date}. Partner confirms dates.` : 'Request to book. Partner confirms dates.'}
        </p>
        <div className="hl-price"><StayNightlyPrice guestNightlyNgn={Number(stay.guest_nightly_ngn ?? 0)} withFeesNote /></div>
      </Link>
    </article>
  );
}
