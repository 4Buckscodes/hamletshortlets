'use client';

import { trackMetaEvent } from '@/lib/analyticsConsent';

/** Email link that reports a Meta Contact event (consent-gated, no personal data). */
export function ContactLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a className={className} href={href} onClick={() => trackMetaEvent('Contact')}>
      {children}
    </a>
  );
}
