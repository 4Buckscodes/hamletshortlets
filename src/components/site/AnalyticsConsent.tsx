'use client';

import Link from 'next/link';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CONSENT_CHANGED_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  getMeasurementId,
  getMetaPixelId,
  isMeasurablePath,
  readConsent,
  storeConsent,
  type ConsentChoice,
} from '@/lib/analyticsConsent';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

const MEASUREMENT_ID = getMeasurementId();
const META_PIXEL_ID = getMetaPixelId();
const TRACKING_ENABLED = Boolean(MEASUREMENT_ID || META_PIXEL_ID);

/**
 * Google Analytics 4 and the Meta Pixel behind a cookie banner. Nothing loads, and no cookie is set, until the visitor
 * accepts. Renders nothing at all when neither NEXT_PUBLIC_GA_MEASUREMENT_ID nor NEXT_PUBLIC_META_PIXEL_ID is configured.
 */
export function AnalyticsConsent() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [ready, setReady] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(false);
  const pageViewSeen = useRef(false);

  useEffect(() => {
    // Read the stored choice after hydration so server and client markup match.
    const init = window.setTimeout(() => {
      const stored = readConsent();
      setChoice(stored);
      setBannerOpen(stored === null);
      setReady(true);
    }, 0);
    const onChange = (event: Event) => setChoice((event as CustomEvent<ConsentChoice>).detail);
    const onOpen = () => setBannerOpen(true);
    window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, onOpen);
    return () => {
      window.clearTimeout(init);
      window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, onOpen);
    };
  }, []);

  // One page_view per route change, only on public pages and only after consent.
  useEffect(() => {
    if (choice !== 'granted' || !isMeasurablePath(pathname)) return;
    window.gtag?.('event', 'page_view', { page_path: pathname, page_location: window.location.href });
    // The pixel's init call fires the first PageView itself; later route changes are reported here.
    if (window.fbq && pageViewSeen.current) window.fbq('track', 'PageView');
    pageViewSeen.current = true;
  }, [choice, pathname]);

  // Withdrawing consent switches measurement off for the rest of the visit.
  useEffect(() => {
    if (choice === 'denied' && window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });
  }, [choice]);

  const decide = useCallback((next: ConsentChoice) => {
    storeConsent(next);
    setBannerOpen(false);
  }, []);

  if (!TRACKING_ENABLED || !ready) return null;

  return (
    <>
      {choice === 'granted' && META_PIXEL_ID ? (
        <Script id="hamlet-meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${META_PIXEL_ID}');${isMeasurablePath(pathname) ? "fbq('track','PageView');" : ''}`}
        </Script>
      ) : null}
      {choice === 'granted' && MEASUREMENT_ID ? (
        <>
          <Script id="hamlet-ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});gtag('js',new Date());gtag('config','${MEASUREMENT_ID}',{send_page_view:false,anonymize_ip:true});`}
          </Script>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`} strategy="afterInteractive" />
        </>
      ) : null}
      {bannerOpen ? (
        <div className="hm-consent" role="dialog" aria-label="Cookie preferences" aria-live="polite">
          <p>
            Analytics cookies? <Link href="/legal#privacy">Details</Link>
          </p>
          <div className="hm-consent-actions">
            <button type="button" className="hm-consent-btn" onClick={() => decide('denied')}>Decline</button>
            <button type="button" className="hm-consent-btn hm-consent-btn-primary" onClick={() => decide('granted')}>Accept</button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Footer control that reopens the banner so a visitor can change their mind. */
export function CookieSettingsButton({ className }: { className?: string }) {
  if (!TRACKING_ENABLED) return null;
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT))}>
      Cookie settings
    </button>
  );
}
