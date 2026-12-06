import { stripInvisible } from './guard.ts';

/**
 * The public summary of a provider listing: an explicit allow-list of fields, with invisible
 * characters removed. Anything not named here (host details, exact addresses, internal ids) is
 * never stored or returned. This file is copied into each function that uses it; a test keeps the
 * copies identical.
 */
export function projectListing(listing: Record<string, unknown>) {
  const text = (value: unknown) => (typeof value === 'string' ? stripInvisible(value) : undefined);
  const number = (value: unknown) => (typeof value === 'number' ? value : undefined);
  const strings = (value: unknown, max: number) =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string').map(stripInvisible).slice(0, max)
      : undefined;

  return {
    id: text(listing.id),
    unique_listing_id: text(listing.unique_listing_id),
    title: text(listing.title),
    city: text(listing.city),
    state: text(listing.state),
    neighborhood: text(listing.neighborhood),
    property_category: text(listing.property_category),
    bedrooms: number(listing.bedrooms),
    bathrooms: number(listing.bathrooms),
    max_guests: number(listing.max_guests),
    price_per_night: number(listing.price_per_night),
    currency: text(listing.currency),
    minimum_stay: number(listing.minimum_stay),
    check_in_time: text(listing.check_in_time),
    check_out_time: text(listing.check_out_time),
    amenities: strings(listing.amenities, 30),
    house_rules: strings(listing.house_rules, 30),
    listing_images: Array.isArray(listing.listing_images)
      ? listing.listing_images.slice(0, 12).flatMap((item: unknown) => {
          if (!item || typeof item !== 'object') return [];
          const image = item as Record<string, unknown>;
          if (typeof image.image_url !== 'string') return [];
          return [{
            image_url: stripInvisible(image.image_url),
            is_primary: typeof image.is_primary === 'boolean' ? image.is_primary : false,
          }];
        })
      : undefined,
  };
}
