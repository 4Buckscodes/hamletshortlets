/** Cookie-consent helpers. Analytics stays off until a visitor explicitly accepts. */
export const CONSENT_STORAGE_KEY = 'hamlet_cookie_consent';
export const OPEN_COOKIE_SETTINGS_EVENT = 'hamlet:open-cookie-settings';
export const CONSENT_CHANGED_EVENT = 'hamlet:cookie-consent-changed';

export type ConsentChoice = 'granted' | 'denied';

/** Signed-in and operational areas are never measured. */
const PRIVATE_PREFIXES = ['/admin', '/account', '/partners', '/auth', '/signin'];

export function isMeasurablePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return !PRIVATE_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function readConsent(): ConsentChoice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

export function storeConsent(choice: ConsentChoice): void {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    /* storage blocked: the choice simply applies to this visit */
  }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: choice }));
}

/** A valid GA4 id looks like G-XXXXXXXXXX. Anything else disables analytics entirely. */
export function getMeasurementId(raw: string | undefined = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID): string | null {
  const id = raw?.trim() ?? '';
  return /^G-[A-Z0-9]{6,}$/.test(id) ? id : null;
}

export type MetaEventName =
  | 'ViewContent'
  | 'Search'
  | 'Lead'
  | 'Contact';

/**
 * Sends a standard Meta Pixel event. A no-op unless the visitor accepted analytics and the pixel has loaded,
 * so it is safe to call anywhere on the client. Never pass names, emails, phones, references or payment data.
 */
export function trackMetaEvent(name: MetaEventName, params?: Record<string, string | number | string[]>): void {
  if (typeof window === 'undefined') return;
  const fbq = (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq;
  if (typeof fbq !== 'function') return;
  if (readConsent() !== 'granted' || !isMeasurablePath(window.location.pathname)) return;
  if (params) fbq('track', name, params);
  else fbq('track', name);
}

/** A valid Meta Pixel id is a 15-16 digit number. Anything else disables the pixel entirely. */
export function getMetaPixelId(raw: string | undefined = process.env.NEXT_PUBLIC_META_PIXEL_ID): string | null {
  const id = raw?.trim() ?? '';
  return /^\d{15,16}$/.test(id) ? id : null;
}
