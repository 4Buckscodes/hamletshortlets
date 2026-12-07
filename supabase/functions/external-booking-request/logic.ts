/**
 * Pure helpers for the external-booking-request function: input checks and provider replies.
 * Kept separate from the Deno entrypoint so they can be unit tested.
 */

export type ExternalRequestInput = {
  listingId: string;
  title: string;
  location: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  specialRequests: string | null;
  shareSessionKey: string | null;
  shareToken: string | null;
};

const LISTING_ID = /^[A-Za-z0-9_-]{1,80}$/;
const SHARE_TOKEN = /^[a-z0-9_-]{4,120}$/;

export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function lagosToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Removes invisible characters (zero-width, direction marks, tags, variation selectors). */
function stripInvisible(value: string): string {
  let out = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const hidden =
      code === 0x00ad ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2060 && code <= 0x2064) ||
      (code >= 0x2066 && code <= 0x206f) ||
      code === 0xfeff ||
      (code >= 0xfe00 && code <= 0xfe0e) ||
      (code >= 0xe0000 && code <= 0xe007f) ||
      (code >= 0xe0100 && code <= 0xe01ef);
    if (!hidden) out += char;
  }
  return out;
}

/** Removes angle brackets and control characters, collapses whitespace, and caps the length. */
export function cleanLabel(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const visible = stripInvisible(value);
  return Array.from(visible.replace(/[<>]/g, ''), char => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000);
}

export function parseExternalRequest(
  raw: unknown,
  today: string = lagosToday(),
): { ok: true; value: ExternalRequestInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'The booking request was not valid.' };
  }
  const input = raw as Record<string, unknown>;

  const listingId = typeof input.listing_id === 'string' ? input.listing_id.trim() : '';
  if (!LISTING_ID.test(listingId)) {
    return { ok: false, error: 'This stay could not be identified. Refresh the listing and try again.' };
  }
  const title = cleanLabel(input.title, 180);
  if (!title) return { ok: false, error: 'Refresh this stay and try sending your request again.' };

  const { check_in: checkIn, check_out: checkOut } = input;
  if (!isRealDate(checkIn) || !isRealDate(checkOut)) {
    return { ok: false, error: 'Choose a check-in date and a check-out date.' };
  }
  if (checkIn < today || checkOut <= checkIn) {
    return { ok: false, error: 'Choose valid future dates with check-out after check-in.' };
  }
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 60) return { ok: false, error: 'Bookings must be between 1 and 60 nights.' };

  const guests = Number(input.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
    return { ok: false, error: 'Choose between 1 and 20 guests.' };
  }

  const sessionKey = typeof input.visitor_session_key === 'string' ? input.visitor_session_key.trim() : '';
  const shareToken = typeof input.share_token === 'string' ? input.share_token.trim().toLowerCase() : '';

  return {
    ok: true,
    value: {
      listingId,
      title,
      location: cleanLabel(input.location, 180) || null,
      checkIn,
      checkOut,
      guests,
      specialRequests: cleanLabel(input.special_requests, 1000) || null,
      shareSessionKey: sessionKey.length >= 12 && sessionKey.length <= 128 ? sessionKey : null,
      shareToken: SHARE_TOKEN.test(shareToken) ? shareToken : null,
    },
  };
}

/** Reads the availability flag out of the provider's reply. Null means "needs confirmation". */
export function availabilityFromProvider(payload: unknown): boolean | null {
  const body = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const data = (body.data && typeof body.data === 'object' ? body.data : body) as Record<string, unknown>;
  for (const source of [data, body]) {
    if (typeof source.available === 'boolean') return source.available;
    if (typeof source.is_available === 'boolean') return source.is_available;
  }
  return null;
}

export function newReference(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < 10; i += 1) out += alphabet[bytes[i % bytes.length] % alphabet.length];
  return `HML-${out}`;
}
