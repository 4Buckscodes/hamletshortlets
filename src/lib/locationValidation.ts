/**
 * Conservative location consistency checks for Lagos partner listings.
 *
 * We only block a submission when the selected neighbourhood and the public address
 * contain clearly different, recognised Lagos neighbourhoods. Streets/estates that
 * do not identify a known neighbourhood are left for human verification.
 */
const LOCATION_ALIASES: Record<string, readonly string[]> = {
  'Victoria Island': ['victoria island'],
  Ikoyi: ['ikoyi', 'old ikoyi'],
  'Lekki Phase 1': ['lekki phase 1', 'lekki phase one'],
  Ikate: ['ikate', 'ikate elegushi', 'kusenla'],
  Oniru: ['oniru'],
  'Banana Island': ['banana island'],
  Ajah: ['ajah', 'sangotedo', 'chevron'],
  Yaba: ['yaba', 'sabo', 'akoka', 'alagomeji', 'abule ijesha'],
  Shomolu: ['shomolu', 'somolu', 'onipanu', 'palmgrove', 'palm grove', 'pedro', 'bariga'],
  Surulere: ['surulere', 'bode thomas', 'adeniran ogunsanya', 'eric moore', 'ojuelegba'],
  Gbagada: ['gbagada', 'ifako', 'medina'],
  Maryland: ['maryland', 'mende'],
  'Ikeja GRA': ['ikeja gra'],
  Ikeja: ['ikeja', 'opebi', 'allen', 'adeniyi jones'],
  Ilupeju: ['ilupeju'],
  'Ebute Metta': ['ebute metta'],
  Ogudu: ['ogudu'],
  Magodo: ['magodo'],
};

const LEKKI_CORRIDOR = new Set(['Lekki Phase 1', 'Ikate', 'Oniru']);

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  const normalizedHaystack = ` ${normalize(haystack)} `;
  const normalizedPhrase = ` ${normalize(phrase)} `;
  return normalizedHaystack.includes(normalizedPhrase);
}

function detectedAddressAreas(address: string): string[] {
  return Object.entries(LOCATION_ALIASES)
    .filter(([, aliases]) => aliases.some(alias => containsPhrase(address, alias)))
    .map(([area]) => area);
}

function areasAreCompatible(selected: string, detected: string): boolean {
  if (selected === detected) return true;
  // Ikate and Oniru are commonly described under the wider Lekki Phase 1/Lekki corridor.
  if (LEKKI_CORRIDOR.has(selected) && LEKKI_CORRIDOR.has(detected)) return true;
  // The generic Ikeja label may be used for an Ikeja GRA address, but not vice versa.
  if (selected === 'Ikeja' && detected === 'Ikeja GRA') return true;
  return false;
}

export interface LocationConsistencyResult {
  ok: boolean;
  message?: string;
  detectedAreas: string[];
}

/** Returns a blocking error only for a clear contradiction, never for an unrecognised street. */
export function validateLagosLocationConsistency(
  selectedArea: string,
  publicAddress: string,
): LocationConsistencyResult {
  const selected = Object.keys(LOCATION_ALIASES).find(
    area => normalize(area) === normalize(selectedArea),
  );
  const detectedAreas = detectedAddressAreas(publicAddress);
  if (!selected || detectedAreas.length === 0) {
    return { ok: true, detectedAreas };
  }

  const contradictions = detectedAreas.filter(area => !areasAreCompatible(selected, area));
  if (contradictions.length === 0) {
    return { ok: true, detectedAreas };
  }

  const detectedLabel = contradictions.join(', ');
  return {
    ok: false,
    detectedAreas,
    message: `The selected neighbourhood is ${selectedArea}, but the public address appears to mention ${detectedLabel}. Please correct the neighbourhood or address so the listing appears in the right search results.`,
  };
}
