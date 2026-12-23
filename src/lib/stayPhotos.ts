/** A stay with no usable photo is not shown to guests. These checks decide that in one place. */
const usable = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function hasOwnStayPhoto(stay: { image_urls?: readonly string[] | null }): boolean {
  return (stay.image_urls ?? []).some(usable);
}

/** Partner records come from outside, so a missing or malformed one counts as "no photo" instead of throwing. */
export function hasProviderStayPhoto(stay: { listing_images?: ReadonlyArray<{ image_url?: string | null }> | null } | null | undefined): boolean {
  const images = stay?.listing_images;
  return Array.isArray(images) && images.some(image => usable(image?.image_url));
}
