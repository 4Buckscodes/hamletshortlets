/** Photos for the fanned "see more" tile: distinct, real listing photos, partner listings first so the hand is full even when few own stays exist. */
type Own = { image_urls?: readonly string[] | null };
type Partner = { id?: string; unique_listing_id?: string; listing_images?: ReadonlyArray<{ image_url?: string | null }> | null };

const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function pickFanPhotos({ own, partner, partnerShownKeys = [], limit = 5 }: { own: readonly Own[]; partner: readonly Partner[]; partnerShownKeys?: readonly string[]; limit?: number }): string[] {
  const key = (stay: Partner) => stay.id || stay.unique_listing_id || '';
  const shown = new Set(partnerShownKeys);
  const partnerPhoto = (stay: Partner) => (stay.listing_images ?? []).map(image => clean(image?.image_url)).find(Boolean) ?? '';
  const ordered = [
    ...partner.filter(stay => !shown.has(key(stay))).map(partnerPhoto),
    ...partner.filter(stay => shown.has(key(stay))).map(partnerPhoto),
    ...own.map(stay => (stay.image_urls ?? []).map(clean).find(Boolean) ?? ''),
    ...own.flatMap(stay => (stay.image_urls ?? []).slice(1).map(clean)),
  ];
  return Array.from(new Set(ordered.filter(Boolean))).slice(0, limit);
}
