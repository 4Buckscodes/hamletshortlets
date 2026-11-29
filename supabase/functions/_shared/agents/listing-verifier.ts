import {
  type Severity,
  type SuggestionDraft,
  SEVERITY_RANK,
  maxSeverity,
} from './types.ts';

export interface VerifierProperty {
  id: string;
  title: string;
  area: string;
  public_address: string;
  property_type: string;
  nightly_rate: number;
  bedrooms: number;
  capacity: number;
  amenities: string[] | null;
  image_urls: string[] | null;
  house_rules: string[] | null;
  status: string;
  verification: Record<string, unknown> | null;
}

export interface ListingFinding {
  code: string;
  severity: Severity;
  message: string;
}

const CHECKS = ['ownership', 'identity', 'authority', 'inspection'] as const;
export const MIN_PHOTOS = 5;

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Deterministic review of one submitted listing against the approved inventory. */
export function reviewListing(
  property: VerifierProperty,
  approvedPeers: VerifierProperty[],
): ListingFinding[] {
  const findings: ListingFinding[] = [];
  const photos = property.image_urls ?? [];

  if (photos.length < MIN_PHOTOS) {
    findings.push({
      code: 'few_photos',
      severity: photos.length === 0 ? 'high' : 'medium',
      message: `Only ${photos.length} photo${photos.length === 1 ? '' : 's'} (minimum ${MIN_PHOTOS}).`,
    });
  }
  if (new Set(photos).size !== photos.length) {
    findings.push({
      code: 'repeated_photo',
      severity: 'low',
      message: 'The same photo is uploaded more than once.',
    });
  }

  const peers = approvedPeers.filter(peer => peer.id !== property.id);
  const photoSet = new Set(photos);
  const sharedWith = peers.find(peer => (peer.image_urls ?? []).some(url => photoSet.has(url)));
  if (sharedWith) {
    findings.push({
      code: 'photo_reused',
      severity: 'critical',
      message: `A photo is already used by the approved listing "${sharedWith.title}". Possible duplicate or copied listing.`,
    });
  }

  const address = normalise(property.public_address);
  const sameAddress = address.length > 8
    ? peers.find(peer => normalise(peer.public_address) === address)
    : undefined;
  if (sameAddress) {
    findings.push({
      code: 'address_duplicate',
      severity: 'high',
      message: `Same address as the approved listing "${sameAddress.title}".`,
    });
  }

  const areaPeers = peers.filter(peer => peer.area === property.area && peer.nightly_rate > 0);
  if (areaPeers.length >= 3 && property.nightly_rate > 0) {
    const mid = median(areaPeers.map(peer => peer.nightly_rate));
    const ratio = property.nightly_rate / mid;
    if (ratio < 0.4 || ratio > 2.5) {
      findings.push({
        code: 'price_outlier',
        severity: 'medium',
        message: `Nightly rate is ${ratio.toFixed(1)}× the ${property.area} median of ${Math.round(mid).toLocaleString('en-NG')}. Confirm it is intentional.`,
      });
    }
  }

  if (property.capacity > Math.max(2, property.bedrooms * 4)) {
    findings.push({
      code: 'capacity_vs_bedrooms',
      severity: 'medium',
      message: `Capacity of ${property.capacity} looks high for ${property.bedrooms} bedroom${property.bedrooms === 1 ? '' : 's'}.`,
    });
  }
  if (!(property.amenities ?? []).length) {
    findings.push({ code: 'no_amenities', severity: 'low', message: 'No amenities listed.' });
  }
  if (!(property.house_rules ?? []).length) {
    findings.push({ code: 'no_house_rules', severity: 'low', message: 'No house rules listed.' });
  }

  const verification = property.verification ?? {};
  const missing: string[] = [];
  const awaitingReview: string[] = [];
  for (const check of CHECKS) {
    const state = String(verification[check] ?? 'missing');
    if (state === 'missing' || state === 'self_reported') missing.push(check);
    else if (state === 'pending_review') awaitingReview.push(check);
  }
  if (missing.length) {
    findings.push({
      code: 'evidence_missing',
      severity: 'high',
      message: `No acceptable evidence yet for: ${missing.join(', ')}.`,
    });
  }
  if (awaitingReview.length) {
    findings.push({
      code: 'evidence_to_review',
      severity: 'info',
      message: `Evidence submitted and waiting for a human check: ${awaitingReview.join(', ')}.`,
    });
  }
  return findings;
}

export function recommendationFor(findings: ListingFinding[]): {
  verdict: 'ready_for_review' | 'request_correction' | 'hold';
  text: string;
} {
  const worst = findings.reduce<Severity>((acc, f) => maxSeverity(acc, f.severity), 'info');
  if (findings.some(f => f.code === 'photo_reused' || f.code === 'address_duplicate')) {
    return {
      verdict: 'hold',
      text: 'Hold. Check for a duplicate or copied listing before anything else.',
    };
  }
  if (SEVERITY_RANK[worst] >= SEVERITY_RANK.medium) {
    return {
      verdict: 'request_correction',
      text: 'Ask the partner to fix the listed items, then review again.',
    };
  }
  return {
    verdict: 'ready_for_review',
    text: 'Nothing blocking from the automated checks. Do the human verification and decide.',
  };
}

export function verifyListings(
  submitted: VerifierProperty[],
  approved: VerifierProperty[],
): SuggestionDraft[] {
  return submitted
    .filter(property => property.status === 'submitted')
    .map(property => {
      const findings = reviewListing(property, approved);
      const { verdict, text } = recommendationFor(findings);
      const severity = findings.reduce<Severity>((acc, f) => maxSeverity(acc, f.severity), 'info');
      return {
        agent: 'listing-verifier' as const,
        kind: `listing_${verdict}`,
        severity: verdict === 'ready_for_review' ? 'info' : severity,
        targetType: 'property' as const,
        targetId: property.id,
        title: `Review "${property.title}" (${property.area})`,
        summary: findings.length
          ? findings.map(f => `• ${f.message}`).join('\n')
          : 'No issues found by the automated checks.',
        recommendation: text,
        evidence: { findings, verification: property.verification ?? {} },
        linkPath: '/admin/properties',
        dedupeKey: `property:${property.id}`,
      };
    });
}
