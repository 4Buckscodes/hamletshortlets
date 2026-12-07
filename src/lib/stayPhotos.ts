/** A stay with no usable photo is not shown to guests. These checks decide that in one place. */
const usable = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function hasOwnStayPhoto(stay: { image_urls?: readonly string[] | null }): boolean {
  return (stay.image_urls ?? []).some(usable);
}

export function hasProviderStayPhoto(stay: { listing_images?: ReadonlyArray<{ image_url?: string | null }> | null }): boolean {
  return (stay.listing_images ?? []).some(image => usable(image?.image_url));
}
