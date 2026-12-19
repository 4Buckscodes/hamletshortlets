import { describe, expect, it } from 'vitest';
import { buildChannelCopy, SHARE_TONES, X_POST_LIMIT, xPostLength, type ShareChannel, type ShareTone } from './channel-copy';

const stay = { title: 'Spacious Shortlet Apartment @Akoka', area: 'Akoka', bedrooms: 1, capacity: 2, guestNightlyNgn: 48000 };
const url = 'https://hamlet.rest/stays/akoka-1?ref=hsl_abcdefghijklmnop';

describe('channel copy', () => {
  it('always includes the tracked link for WhatsApp and X, in every tone', () => {
    for (const channel of ['whatsapp', 'x'] as ShareChannel[]) {
      for (const { id } of SHARE_TONES) {
        expect(buildChannelCopy({ stay, channel, tone: id, url, includePrice: true })).toContain(url);
      }
    }
  });

  it('keeps Instagram copy free of the raw link (stories use a link sticker)', () => {
    const copy = buildChannelCopy({ stay, channel: 'instagram', tone: 'warm', url, includePrice: true });
    expect(copy).not.toContain('https://');
    expect(copy).toContain('link sticker');
  });

  it('leaves the nightly rate out when asked', () => {
    for (const channel of ['whatsapp', 'instagram', 'x'] as ShareChannel[]) {
      const copy = buildChannelCopy({ stay, channel, tone: 'polished', url, includePrice: false });
      expect(copy).not.toMatch(/₦|NGN/);
    }
  });

  it('never claims verification', () => {
    for (const channel of ['whatsapp', 'instagram', 'x'] as ShareChannel[]) {
      for (const { id } of SHARE_TONES) {
        expect(buildChannelCopy({ stay, channel, tone: id as ShareTone, url, includePrice: true })).not.toMatch(/verified/i);
      }
    }
  });

  it('fits an X post within 280 characters even for a very long title', () => {
    const long = { ...stay, title: 'A'.repeat(300) };
    for (const { id } of SHARE_TONES) {
      const copy = buildChannelCopy({ stay: long, channel: 'x', tone: id, url, includePrice: true });
      expect(xPostLength(copy, url)).toBeLessThanOrEqual(X_POST_LIMIT);
      expect(copy).toContain(url);
    }
  });
});
