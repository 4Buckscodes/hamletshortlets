// ─── Stay File ───────────────────────────────────────────────────────────────
// The Stay File is a read-only view over a confirmed booking. It never invents content:
// every row comes from the booking record or the approved Wayfinder guide, and a section
// with nothing real to show is left out rather than filled with placeholder copy.

export type StayFileRow = { label: string; value: string };

export type StayFileCheck = { label: string; done: boolean };

export const ESSENTIAL_KEYS = ['power', 'water', 'internet', 'cooling', 'kitchen', 'security'] as const;
export type EssentialKey = (typeof ESSENTIAL_KEYS)[number];
export const ESSENTIAL_LABELS: Record<EssentialKey, string> = {
  power: 'Power',
  water: 'Water',
  internet: 'Internet',
  cooling: 'Cooling',
  kitchen: 'Kitchen',
  security: 'Security',
};

export interface HostEssential {
  key: EssentialKey;
  headline: string;
  note?: string | null;
  status?: 'ok' | 'warn' | null;
  status_label?: string | null;
}

/** Response of `get_guest_booking_stay_file`. */
export interface StayFileHostPayload {
  house_rules?: string[] | null;
  essentials?: HostEssential[] | null;
  quirks?: string[] | null;
  signed_off_at?: string | null;
  places?: Array<{ category: string; name: string; note?: string | null; distance_label?: string | null }> | null;
}

export const PLACE_CATEGORY_LABELS: Record<string, string> = {
  eat: 'Eat',
  coffee: 'Coffee',
  groceries: 'Groceries',
  pharmacy: 'Pharmacy',
  hospital: 'Hospital',
  cash: 'Cash',
  transport: 'Transport',
};

export interface StayFileInput {
  booking: {
    id: string;
    reference: string;
    check_in: string;
    check_out: string;
    guest_count: number;
    status: string;
    accommodation_subtotal?: number | null;
    mandatory_total?: number | null;
    hamlet_guest_fee?: number | null;
    guest_total: number;
    refundable_deposit: number;
  };
  /** Response of the `get_guest_booking_wayfinder` RPC. */
  wayfinder: WayfinderPayload | null;
  /** Host-authored sections; null when the function is not deployed or returned nothing. */
  host?: StayFileHostPayload | null;
  guestFirstName?: string | null;
}

export interface WayfinderPayload {
  property_title?: string | null;
  area?: string | null;
  city?: string | null;
  public_address?: string | null;
  public_landmarks?: string | null;
  guide_available?: boolean;
  guide?: {
    guest_introduction?: string | null;
    estate_or_building_name?: string | null;
    entrance_instructions?: string | null;
    security_desk_instructions?: string | null;
    building_instructions?: string | null;
    route_to_door?: string | null;
    parking_or_dropoff_instructions?: string | null;
    arrival_restrictions?: string | null;
    checkin_window_label?: string | null;
    checkin_instructions?: string | null;
    arrival_contact_name?: string | null;
    arrival_contact_role?: string | null;
    arrival_contact_phone?: string | null;
    coordinates_checked?: boolean | null;
    written_directions_checked?: boolean | null;
    photos_checked?: boolean | null;
    physically_visited?: boolean | null;
    guest_arrival_tested?: boolean | null;
    verified_at?: string | null;
  } | null;
  has_sensitive_codes?: boolean;
  codes_unlocked?: boolean;
  codes_unlock_at?: string | null;
  secrets?: {
    gate_access_code?: string | null;
    building_access_code?: string | null;
    lockbox_or_smartlock_code?: string | null;
    wifi_network_name?: string | null;
    wifi_password?: string | null;
  } | null;
}

export interface StayFile {
  reference: string;
  guestFirstName: string | null;
  title: string;
  areaLine: string;
  kicker: string;
  nights: number;
  checkIn: string;
  checkOut: string;
  guestsLabel: string;
  verification: { date: string; checks: StayFileCheck[] } | null;
  address: { lines: string[]; copyText: string; landmark: string | null } | null;
  arrival: StayFileRow[];
  arrivalSteps: StayFileRow[];
  codes: { rows: StayFileRow[]; unlockAt: string | null };
  contact: { name: string; role: string | null; phone: string } | null;
  ledger: { rows: StayFileRow[]; total: StayFileRow | null; deposit: number };
  essentials: Array<{ key: EssentialKey; label: string; headline: string; note: string | null; chip: { tone: 'ok' | 'warn'; text: string } | null }>;
  /** Date the host confirmed the essentials and quirks, or null when they never did. */
  hostSignedOff: string | null;
  quirks: string[];
  houseRules: string[];
  places: Array<{ category: string; categoryLabel: string; name: string; note: string | null; distance: string | null }>;
}

const clean = (value: string | null | undefined): string | null => {
  const text = (value ?? '').trim();
  return text ? text : null;
};

const asUtc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

export function nightsBetween(checkIn: string, checkOut: string): number {
  const n = Math.round((asUtc(checkOut).getTime() - asUtc(checkIn).getTime()) / 86_400_000);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function dayLabel(iso: string, withYear = false): string {
  const date = asUtc(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

function kickerLabel(checkIn: string, checkOut: string): string {
  const a = asUtc(checkIn);
  const b = asUtc(checkOut);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return '';
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString('en-NG', { ...opts, timeZone: 'UTC' });
  return `${fmt(a, { weekday: 'long', day: 'numeric', month: 'long' })} to ${fmt(b, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })}`;
}

const naira = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(
    Math.round(n),
  );

/** Only the checks HAMLET actually recorded; a missing check is never shown as passed. */
export function verificationChecks(guide: NonNullable<WayfinderPayload['guide']>): StayFileCheck[] {
  return [
    { label: 'Pin and route checked', done: Boolean(guide.coordinates_checked && guide.written_directions_checked) },
    { label: 'Photos checked', done: Boolean(guide.photos_checked) },
    { label: 'Visited in person', done: Boolean(guide.physically_visited) },
    { label: 'Arrival tested as a guest', done: Boolean(guide.guest_arrival_tested) },
  ];
}

export function buildStayFile(input: StayFileInput): StayFile {
  const { booking, wayfinder } = input;
  const guide = wayfinder?.guide ?? null;
  const nights = nightsBetween(booking.check_in, booking.check_out);

  // Address: the public address plus the estate or building from the approved guide.
  const addressLines = [clean(guide?.estate_or_building_name), clean(wayfinder?.public_address)].filter(
    (line): line is string => Boolean(line),
  );
  const areaLine = [clean(wayfinder?.area), clean(wayfinder?.city)].filter(Boolean).join(', ');
  const address = addressLines.length
    ? {
        lines: addressLines,
        copyText: [...addressLines, areaLine].filter(Boolean).join(', '),
        landmark: clean(wayfinder?.public_landmarks),
      }
    : null;

  const arrival: StayFileRow[] = [
    { label: 'Check-in', value: clean(guide?.checkin_window_label) ?? '' },
    { label: 'Check-in method', value: clean(guide?.checkin_instructions) ?? '' },
    { label: 'Arrival restrictions', value: clean(guide?.arrival_restrictions) ?? '' },
  ].filter(row => row.value);

  const arrivalSteps: StayFileRow[] = [
    { label: 'Getting in', value: clean(guide?.entrance_instructions) ?? '' },
    { label: 'Security desk', value: clean(guide?.security_desk_instructions) ?? '' },
    { label: 'The building', value: clean(guide?.building_instructions) ?? '' },
    { label: 'To your door', value: clean(guide?.route_to_door) ?? '' },
    { label: 'Parking and drop-off', value: clean(guide?.parking_or_dropoff_instructions) ?? '' },
  ].filter(row => row.value);

  // Codes appear only when the server says they are unlocked for this booking window.
  const secrets = wayfinder?.has_sensitive_codes && wayfinder?.codes_unlocked ? wayfinder.secrets : null;
  const codeRows: StayFileRow[] = [
    { label: 'Gate code', value: clean(secrets?.gate_access_code) ?? '' },
    { label: 'Building code', value: clean(secrets?.building_access_code) ?? '' },
    { label: 'Lockbox or smart-lock code', value: clean(secrets?.lockbox_or_smartlock_code) ?? '' },
    { label: 'Wi-Fi network', value: clean(secrets?.wifi_network_name) ?? '' },
    { label: 'Wi-Fi password', value: clean(secrets?.wifi_password) ?? '' },
  ].filter(row => row.value);

  const contactPhone = clean(guide?.arrival_contact_phone);
  const contact = contactPhone
    ? {
        name: clean(guide?.arrival_contact_name) ?? 'Your arrival contact',
        role: clean(guide?.arrival_contact_role),
        phone: contactPhone,
      }
    : null;

  // Money comes straight from the booking record. The deposit is held on top of the stay total.
  const accommodation = Number(booking.accommodation_subtotal ?? 0);
  const mandatory = Number(booking.mandatory_total ?? 0);
  const fee = Number(booking.hamlet_guest_fee ?? 0);
  const ledgerRows: StayFileRow[] = [];
  if (accommodation > 0) {
    ledgerRows.push({
      label: nights > 0 ? `${nights} ${nights === 1 ? 'night' : 'nights'} accommodation` : 'Accommodation',
      value: naira(accommodation),
    });
  }
  if (mandatory > 0) ledgerRows.push({ label: 'Mandatory charges', value: naira(mandatory) });
  if (fee > 0) ledgerRows.push({ label: 'HAMLET fee', value: naira(fee) });
  ledgerRows.push({ label: 'Stay total', value: naira(booking.guest_total) });
  if (booking.refundable_deposit > 0) {
    ledgerRows.push({ label: 'Refundable deposit', value: naira(booking.refundable_deposit) });
  }
  const held = booking.guest_total + Math.max(0, booking.refundable_deposit);

  // Host sections. The essentials and quirks count only with a sign-off date.
  const host = input.host ?? null;
  const signedOff = clean(host?.signed_off_at);
  const signedDate = signedOff ? new Date(signedOff) : null;
  const hostSignedOff =
    signedDate && !Number.isNaN(signedDate.getTime())
      ? signedDate.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })
      : null;
  const essentials = hostSignedOff
    ? (host?.essentials ?? [])
        .filter(item => (ESSENTIAL_KEYS as readonly string[]).includes(item?.key) && clean(item.headline))
        .map(item => {
          const chipText = clean(item.status_label);
          return {
            key: item.key,
            label: ESSENTIAL_LABELS[item.key],
            headline: clean(item.headline) as string,
            note: clean(item.note),
            chip: chipText && (item.status === 'ok' || item.status === 'warn')
              ? { tone: item.status, text: chipText }
              : null,
          };
        })
    : [];
  const quirks = hostSignedOff ? (host?.quirks ?? []).map(q => clean(q)).filter((q): q is string => Boolean(q)) : [];
  const houseRules = (host?.house_rules ?? []).map(r => clean(r)).filter((r): r is string => Boolean(r));
  const places = (host?.places ?? [])
    .filter(place => clean(place.name))
    .map(place => ({
      category: place.category,
      categoryLabel: PLACE_CATEGORY_LABELS[place.category] ?? place.category,
      name: clean(place.name) as string,
      note: clean(place.note),
      distance: clean(place.distance_label),
    }));

  const verifiedAt = clean(guide?.verified_at);
  const verifiedDate = verifiedAt ? new Date(verifiedAt) : null;
  const verification =
    guide && verifiedDate && !Number.isNaN(verifiedDate.getTime())
      ? {
          date: verifiedDate.toLocaleDateString('en-NG', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Africa/Lagos',
          }),
          checks: verificationChecks(guide),
        }
      : null;

  return {
    reference: booking.reference,
    guestFirstName: clean(input.guestFirstName),
    title: clean(wayfinder?.property_title) ?? 'Your stay',
    areaLine,
    kicker: kickerLabel(booking.check_in, booking.check_out),
    nights,
    checkIn: dayLabel(booking.check_in),
    checkOut: dayLabel(booking.check_out),
    guestsLabel: `${booking.guest_count} ${booking.guest_count === 1 ? 'guest' : 'guests'}`,
    verification,
    address,
    arrival,
    arrivalSteps,
    codes: { rows: codeRows, unlockAt: wayfinder?.has_sensitive_codes && !wayfinder.codes_unlocked ? wayfinder.codes_unlock_at ?? null : null },
    contact,
    ledger: {
      rows: ledgerRows,
      total: { label: 'Total held', value: naira(held) },
      deposit: Math.max(0, booking.refundable_deposit),
    },
    essentials,
    hostSignedOff,
    quirks,
    houseRules,
    places,
  };
}

/** A Stay File exists only once the booking is confirmed (or finished). */
export function canOpenStayFile(status: string): boolean {
  return status === 'confirmed' || status === 'completed';
}
