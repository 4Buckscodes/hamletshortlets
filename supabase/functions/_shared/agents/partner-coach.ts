import { type Severity, type SuggestionDraft, hoursBetween } from './types.ts';

export interface CoachProperty {
  id: string;
  title: string;
  area: string;
  status: string;
  nightly_rate: number;
  image_urls: string[] | null;
  amenities: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface CoachBooking {
  id: string;
  property_id: string;
  status: string;
  created_at: string;
}

export interface CoachAccess {
  property_id: string;
  user_id: string;
  partner_name: string;
}

export const COACH_THRESHOLDS = {
  correctionNudgeDays: 3,
  correctionEscalateDays: 7,
  listingAgeForConversionDays: 45,
  noBookingWindowDays: 45,
  strongPhotoCount: 8,
  pendingRequestsPerPartner: 2,
} as const;

const OPEN_REQUEST = new Set(['requested', 'checking']);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Concrete, plain-language tips for a listing that is live but not getting booked. */
export function listingTips(property: CoachProperty, areaRates: number[]): string[] {
  const tips: string[] = [];
  const photos = (property.image_urls ?? []).length;
  if (photos < COACH_THRESHOLDS.strongPhotoCount) {
    tips.push(`Add photos (${photos} now, aim for ${COACH_THRESHOLDS.strongPhotoCount}+): living room, bedroom, bathroom, kitchen, entrance.`);
  }
  if ((property.amenities ?? []).length < 5) {
    tips.push('List more amenities guests search for: Wi-Fi, generator or inverter, air conditioning, water, security.');
  }
  if (areaRates.length >= 3 && property.nightly_rate > 0) {
    const mid = median(areaRates);
    if (property.nightly_rate > mid * 1.3) {
      tips.push(`The nightly rate is above the ${property.area} middle price. Compare it with similar stays.`);
    }
  }
  tips.push('Keep the availability calendar current so guests see real dates.');
  return tips;
}

export function coachPartners(
  properties: CoachProperty[],
  bookings: CoachBooking[],
  access: CoachAccess[],
  now: Date,
): SuggestionDraft[] {
  const t = COACH_THRESHOLDS;
  const out: SuggestionDraft[] = [];
  const approvedRates = (area: string, excludeId: string) =>
    properties
      .filter(p => p.status === 'approved' && p.area === area && p.id !== excludeId && p.nightly_rate > 0)
      .map(p => p.nightly_rate);
  const partnersOf = (propertyId: string) =>
    access.filter(a => a.property_id === propertyId).map(a => a.partner_name || 'Unnamed partner');

  // 1. Listings sent back for correction that nobody has fixed.
  for (const property of properties.filter(p => p.status === 'needs_correction')) {
    const days = hoursBetween(property.updated_at, now) / 24;
    if (days < t.correctionNudgeDays) continue;
    const severity: Severity = days >= t.correctionEscalateDays ? 'medium' : 'low';
    out.push({
      agent: 'partner-coach',
      kind: 'correction_stalled',
      severity,
      targetType: 'property',
      targetId: property.id,
      title: `"${property.title}": correction not resubmitted for ${Math.floor(days)} days`,
      summary: `Sent back for correction ${Math.floor(days)} days ago. Partner: ${partnersOf(property.id).join(', ') || 'unknown'}.`,
      recommendation: 'Send a short reminder with exactly what to fix. If there is still no reply after a week, offer help on a call.',
      evidence: { partners: partnersOf(property.id), area: property.area },
      linkPath: '/admin/properties',
      dedupeKey: `property:${property.id}:correction_stalled`,
    });
  }

  // 2. Approved listings that are not turning into booking requests.
  const cutoff = new Date(now.getTime() - t.noBookingWindowDays * 86_400_000);
  for (const property of properties.filter(p => p.status === 'approved')) {
    const ageDays = hoursBetween(property.created_at, now) / 24;
    if (ageDays < t.listingAgeForConversionDays) continue;
    const recent = bookings.some(b => b.property_id === property.id && new Date(b.created_at) >= cutoff);
    if (recent) continue;
    const tips = listingTips(property, approvedRates(property.area, property.id));
    out.push({
      agent: 'partner-coach',
      kind: 'listing_not_converting',
      severity: 'low',
      targetType: 'property',
      targetId: property.id,
      title: `"${property.title}": no booking requests in ${t.noBookingWindowDays} days`,
      summary: `Live for ${Math.floor(ageDays)} days without a request.\n${tips.map(tip => `• ${tip}`).join('\n')}`,
      recommendation: 'Share these tips with the partner and ask what they would change.',
      evidence: { tips, partners: partnersOf(property.id), area: property.area },
      linkPath: '/admin/properties',
      dedupeKey: `property:${property.id}:not_converting`,
    });
  }

  // 3. Partners sitting on several unanswered requests.
  const openByPartner = new Map<string, { name: string; count: number; oldest: string }>();
  for (const booking of bookings.filter(b => OPEN_REQUEST.has(b.status))) {
    for (const a of access.filter(x => x.property_id === booking.property_id)) {
      const entry = openByPartner.get(a.user_id) ?? { name: a.partner_name || 'Unnamed partner', count: 0, oldest: booking.created_at };
      entry.count += 1;
      if (new Date(booking.created_at) < new Date(entry.oldest)) entry.oldest = booking.created_at;
      openByPartner.set(a.user_id, entry);
    }
  }
  for (const [userId, entry] of openByPartner) {
    if (entry.count < t.pendingRequestsPerPartner) continue;
    out.push({
      agent: 'partner-coach',
      kind: 'requests_piling_up',
      severity: 'medium',
      targetType: 'partner',
      targetId: userId,
      title: `${entry.name} has ${entry.count} unanswered booking requests`,
      summary: `The oldest has waited ${Math.floor(hoursBetween(entry.oldest, now))} hours.`,
      recommendation: 'Contact the partner today. Ask if they need calendar or notification help.',
      evidence: { requests: entry.count, oldestRequestAt: entry.oldest },
      linkPath: '/admin/bookings',
      dedupeKey: `partner:${userId}:requests_piling_up`,
    });
  }
  return out;
}
