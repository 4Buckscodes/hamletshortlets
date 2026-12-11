import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildDefaultExchangeRates, guestFacingNightlyNgn } from './pricing';
import type { ExchangeRateConfig, MandatoryCharge } from './types';

let browserClient: SupabaseClient | null | undefined;

export function getPublicSupabaseEnv(): { url: string; publishableKey: string } | null {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.VITE_SUPABASE_URL?.trim() ||
    '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export function getBrowserSupabase(): SupabaseClient | null {
  if (typeof window === 'undefined') {
    const env = getPublicSupabaseEnv();
    return env
      ? createClient(env.url, env.publishableKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  }
  const winWithOverride = window as Window & {
    __HAMLET_TEST_SUPABASE__?: SupabaseClient | null;
  };
  if (winWithOverride.__HAMLET_TEST_SUPABASE__ !== undefined) {
    return winWithOverride.__HAMLET_TEST_SUPABASE__;
  }
  if (browserClient !== undefined) return browserClient;
  const env = getPublicSupabaseEnv();
  browserClient = env ? createClient(env.url, env.publishableKey) : null;
  return browserClient;
}

export function createServerUserSupabase(accessToken: string): SupabaseClient | null {
  const env = getPublicSupabaseEnv();
  if (!env || !accessToken) return null;
  return createClient(env.url, env.publishableKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Guaranteed live schema columns on `public.properties` across both the currently
 * deployed production schema (`20261024073312`) and local full migrations.
 * Wayfinder-only extension columns (`city`, `public_location_summary`, `wayfinder_status`)
 * are queried only via optional schema-tolerant probes so public listing pages never fail
 * with PostgreSQL 42703 before the Wayfinder migration is applied.
 */
export const PUBLIC_PROPERTY_SELECT =
  'id,title,property_type,area,public_address,nightly_rate,cleaning_fee,mandatory_charges,refundable_deposit,bedrooms,bathrooms,capacity,bed_setup,amenities,image_urls,house_rules,status,verification,trust_label,first_available_date,availability_confirmation_status,created_at,updated_at';

/** Partner-only extension fields. Never add these to public listing selections. */
/**
 * Select list for the security-barrier `public.public_properties` view, the only listing surface
 * anonymous visitors can read. It has the guest-facing nightly price and none of the private
 * owner rate, calendar contact, partner or review-note columns.
 */
export const PUBLIC_VIEW_SELECT =
  'id,title,property_type,area,public_address,guest_nightly_ngn,cleaning_fee,mandatory_charges,refundable_deposit,bedrooms,bathrooms,capacity,bed_setup,amenities,image_urls,house_rules,status,verification,trust_label,first_available_date,availability_confirmation_status,created_at,updated_at,slug,tour_video_provider,tour_video_id';

export const PARTNER_PROPERTY_SELECT = `${PUBLIC_PROPERTY_SELECT},calendar_responsible_person,review_note`;

export interface PublicStayRecord {
  id: string;
  slug: string;
  title: string;
  property_type: string | null;
  area: string | null;
  public_address: string | null;
  guest_nightly_ngn: number | null;
  cleaning_fee: number | string | null;
  mandatory_charges: MandatoryCharge[] | null;
  refundable_deposit: number | string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  capacity: number | null;
  bed_setup: string | null;
  amenities: string[] | null;
  image_urls: string[] | null;
  house_rules: string[] | null;
  status: string;
  verification: Record<string, string> | null;
  trust_label: string | null;
  first_available_date: string | null;
  availability_confirmation_status: string | null;
  created_at: string;
  updated_at?: string | null;
  /** Validated by toTourVideo() before use; absent when the listing has no video. */
  tour_video_provider?: string | null;
  tour_video_id?: string | null;
}

/** Server-boundary projection: raw owner rates never cross into guest/client props. */
export function toPublicStayRecord(raw: Record<string, unknown>): PublicStayRecord {
  const ownerRate = Number(raw.nightly_rate);
  const viewPrice = Number(raw.guest_nightly_ngn);
  const guestNightly = Number.isFinite(viewPrice) && viewPrice > 0
    ? Math.round(viewPrice)
    : Number.isFinite(ownerRate) && ownerRate > 0
      ? guestFacingNightlyNgn(ownerRate)
      : null;
  // Delete sensitive columns explicitly so no unused destructured aliases enter the public projection.
  const publicFields = { ...raw };
  delete publicFields.nightly_rate;
  delete publicFields.calendar_responsible_person;
  return { ...publicFields, guest_nightly_ngn: guestNightly } as PublicStayRecord;
}

export interface OptionalWayfinderLocationMeta {
  deployed: boolean;
  city?: string | null;
  public_location_summary?: string | null;
  public_landmarks?: string[] | null;
  location_accuracy?: string | null;
  wayfinder_status?: string | null;
}

export function isMissingSchemaObjectError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const message = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('does not exist') ||
    message.includes('could not find the function') ||
    message.includes('could not find the table')
  );
}

/**
 * Probes optional Wayfinder public location columns on a property without breaking
 * core property detail rendering when Wayfinder migrations are not yet deployed.
 */
export async function probePropertyWayfinderMeta(
  db: SupabaseClient | null,
  propertyId: string,
): Promise<OptionalWayfinderLocationMeta> {
  if (!db) return { deployed: false };
  const { data, error } = await db
    .from('public_properties')
    .select('city,public_location_summary,public_landmarks,location_accuracy,wayfinder_status')
    .eq('id', propertyId)
    .eq('status', 'approved')
    .maybeSingle();

  if (error) {
    if (isMissingSchemaObjectError(error)) {
      return { deployed: false };
    }
    return { deployed: false };
  }
  if (!data) return { deployed: true };
  return {
    deployed: true,
    city: (data as Record<string, unknown>).city as string | null,
    public_location_summary: (data as Record<string, unknown>).public_location_summary as string | null,
    public_landmarks: (data as Record<string, unknown>).public_landmarks as string[] | null,
    location_accuracy: (data as Record<string, unknown>).location_accuracy as string | null,
    wayfinder_status: (data as Record<string, unknown>).wayfinder_status as string | null,
  };
}

/**
 * Loads configured exchange rates from `currency_exchange_rates`, falling back cleanly
 * to `buildDefaultExchangeRates()` if Supabase is unconfigured or unreachable.
 */
export async function loadActiveExchangeRates(
  db: SupabaseClient | null,
): Promise<ExchangeRateConfig[]> {
  if (!db) return buildDefaultExchangeRates();
  try {
    const { data, error } = await db
      .from('currency_exchange_rates')
      .select('currency,ngn_per_unit,buffer_rate,source,effective_at,expires_at,is_active')
      .eq('is_active', true);
    if (error || !data || data.length === 0) {
      return buildDefaultExchangeRates();
    }
    return data
      .filter(row => row.currency === 'USD' || row.currency === 'GBP')
      .map(row => ({
        currency: row.currency as 'USD' | 'GBP',
        currencyPair: `NGN/${row.currency}`,
        ngnPerUnit: Number(row.ngn_per_unit),
        bufferRate: Number(row.buffer_rate ?? 0.1),
        source: String(row.source || 'supabase_currency_exchange_rates'),
        quoteTtlMinutes: 30,
        effectiveAt: String(row.effective_at || new Date().toISOString()),
        quotedAt: String(row.effective_at || new Date().toISOString()),
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        isActive: Boolean(row.is_active),
      }));
  } catch {
    return buildDefaultExchangeRates();
  }
}

/**
 * Best-effort, non-blocking notification outbox dispatch trigger.
 * Never throws or blocks user booking transitions if Resend is not yet configured.
 */
export async function triggerBookingNotificationDispatchBestEffort(
  db: SupabaseClient | null,
  bookingId: string,
): Promise<{ dispatched: boolean; detail?: string }> {
  if (!db || !bookingId) return { dispatched: false };
  try {
    const { data, error } = await db.functions.invoke('booking-notifications', {
      body: { booking_id: bookingId },
    });
    if (error) {
      return { dispatched: false, detail: error.message };
    }
    const payload = data as { ok?: boolean; sent?: number; skipped?: number } | null;
    return {
      dispatched: Boolean(payload?.ok),
      detail: payload?.ok ? 'Outbox processed' : undefined,
    };
  } catch {
    return { dispatched: false };
  }
}
