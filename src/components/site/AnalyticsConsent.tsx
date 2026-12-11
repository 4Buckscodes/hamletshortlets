'use client';

import Link from 'next/link';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  CONSENT_CHANGED_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  getMeasurementId,
  isMeasurablePath,
  readConsent,
  storeConsent,
  type ConsentChoice,
} from '@/lib/analyticsConsent';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const MEASUREMENT_ID = getMeasurementId();

/**
 * Google Analytics 4 behind a cookie banner. Nothing loads, and no cookie is set, until the visitor
 * accepts. Renders nothing at all when NEXT_PUBLIC_GA_MEASUREMENT_ID is not configured.
 */
export function AnalyticsConsent() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [ready, setReady] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(false);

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
    if (choice !== 'granted' || !window.gtag || !isMeasurablePath(pathname)) return;
    window.gtag('event', 'page_view', { page_path: pathname, page_location: window.location.href });
  }, [choice, pathname]);

  // Withdrawing consent switches measurement off for the rest of the visit.
  useEffect(() => {
    if (choice === 'denied' && window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });
  }, [choice]);

  const decide = useCallback((next: ConsentChoice) => {
    storeConsent(next);
    setBannerOpen(false);
  }, []);

  if (!MEASUREMENT_ID || !ready) return null;

  return (
    <>
      {choice === 'granted' ? (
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
            We use analytics cookies to see which pages help guests find a shortlet. They stay off unless you accept.{' '}
            <Link href="/legal#privacy">Privacy notice</Link>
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
  if (!MEASUREMENT_ID) return null;
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT))}>
      Cookie settings
    </button>
  );
}
