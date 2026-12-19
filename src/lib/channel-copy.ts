import { formatBedroomCountLabel } from '@/lib/discovery';
import { formatNaira } from '@/lib/pricing';

export type ShareChannel = 'whatsapp' | 'instagram' | 'x';
export type ShareTone = 'warm' | 'breezy' | 'local' | 'polished';

export const SHARE_TONES: ReadonlyArray<{ id: ShareTone; label: string }> = [
  { id: 'warm', label: 'Warm' },
  { id: 'breezy', label: 'Breezy' },
  { id: 'local', label: 'Local' },
  { id: 'polished', label: 'Polished' },
];

/** X counts every link as 23 characters, whatever its real length. */
export const X_POST_LIMIT = 280;
export const X_LINK_LENGTH = 23;

export interface ChannelCopyStay {
  title: string;
  area: string | null;
  propertyType?: string | null;
  bedrooms?: number | null;
  capacity?: number | null;
  guestNightlyNgn?: number | null;
}

export interface ChannelCopyInput {
  stay: ChannelCopyStay;
  channel: ShareChannel;
  tone: ShareTone;
  url: string;
  includePrice: boolean;
}

function facts(stay: ChannelCopyStay): string {
  const parts: string[] = [];
  if (typeof stay.bedrooms === 'number') parts.push(formatBedroomCountLabel(stay.bedrooms, stay.propertyType));
  if (typeof stay.capacity === 'number' && stay.capacity > 0) parts.push(`sleeps ${stay.capacity}`);
  return parts.join(' · ');
}

function priceText(stay: ChannelCopyStay, include: boolean): string | null {
  if (!include) return null;
  const nightly = stay.guestNightlyNgn;
  return typeof nightly === 'number' && nightly > 0 ? formatNaira(nightly) : null;
}

function lines(...items: Array<string | null | undefined | false>): string {
  return items.filter((item): item is string => typeof item === 'string').join('\n');
}

function whatsapp(input: ChannelCopyInput): string {
  const { stay, tone, url } = input;
  const area = stay.area?.trim() ? `${stay.area.trim()}, Lagos` : 'Lagos';
  const f = facts(stay);
  const price = priceText(stay, input.includePrice);
  const detail = lines(stay.title.trim(), area, f || null, price && `${price} per night`);
  switch (tone) {
    case 'breezy':
      return lines('Lagos plans sorted 🙌', '', detail, '', 'Have a look and pick your dates:', url);
    case 'local':
      return lines(`${stay.area?.trim() || 'Lagos'} shortlet for you 👌`, '', detail, '', 'Photos, details and dates here:', url);
    case 'polished':
      return lines(detail, '', 'View the listing and request your dates:', url);
    default:
      return lines('Okay, found the one for your Lagos stay. 🤍', '', detail, '', 'See photos and request dates on HAMLET:', url);
  }
}

function instagram(input: ChannelCopyInput): string {
  const { stay, tone } = input;
  const area = stay.area?.trim() || 'Lagos';
  const price = priceText(stay, input.includePrice);
  const head =
    tone === 'breezy' ? 'Your next Lagos stay 🏡' : tone === 'local' ? `${area}, sorted 👌` : tone === 'polished' ? 'Now on HAMLET' : 'Found a good one for you 🤍';
  return lines(head, `${stay.title.trim()} · ${area}`, facts(stay) || null, price && `${price} per night`, '', 'Tap the link sticker to see photos and request dates.');
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(max - 1, 0)).trimEnd()}…`;
}

/** Length of a post the way X counts it: the link is always 23 characters. */
export function xPostLength(text: string, url: string): number {
  return text.split(url).join('x'.repeat(X_LINK_LENGTH)).length;
}

function x(input: ChannelCopyInput): string {
  const { stay, tone, url } = input;
  const area = stay.area?.trim() || 'Lagos';
  const f = facts(stay);
  const price = priceText(stay, input.includePrice);
  const opener =
    tone === 'breezy' ? 'Lagos plans sorted 🙌' : tone === 'local' ? `${area} shortlet 👌` : tone === 'polished' ? '' : 'Found a good one for your Lagos stay 🤍';
  const build = (title: string, withFacts: boolean, withPrice: boolean) =>
    lines(opener || null, `${title} · ${area}`, withFacts && f ? f : null, withPrice && price ? `${price} per night` : null, '', url);
  const title = stay.title.trim();
  for (const [withFacts, withPrice] of [[true, true], [false, true], [false, false]] as const) {
    const post = build(title, withFacts, withPrice);
    if (xPostLength(post, url) <= X_POST_LIMIT) return post;
  }
  // Even the bare post is too long: shorten the title until it fits.
  let budget = title.length;
  let post = build(title, false, false);
  while (xPostLength(post, url) > X_POST_LIMIT && budget > 8) {
    budget -= 6;
    post = build(truncate(title, budget), false, false);
  }
  return post;
}

export function buildChannelCopy(input: ChannelCopyInput): string {
  if (input.channel === 'instagram') return instagram(input);
  if (input.channel === 'x') return x(input);
  return whatsapp(input);
}
