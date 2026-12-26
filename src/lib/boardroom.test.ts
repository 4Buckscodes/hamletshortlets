import { describe, expect, it } from 'vitest';
import { buildMuseBrief, removePersonalDetails, unfinishedParts, whatsAppReplyUrl } from './boardroom';

describe('removePersonalDetails', () => {
  it.each([
    ['Write to ada.obi@example.com please', 'ada.obi'],
    ['Call 0803 555 0123 now', '0803'],
    ['Call +234 (803) 555-0123', '555'],
    ['Call 08035550123.', '0803555'],
    ['Booking HML-YB12CD34 is late', 'YB12CD34'],
    ['My card 4111 1111 1111 1111 failed', '4111'],
    ['The gate code is 4821', '4821'],
    ['door code: 99A1', '99A1'],
    ['OTP 123456 came', '123456'],
    ['I am at 12 Admiralty Way', 'Admiralty'],
    ['I am at No. 8B, Bourdillon Road Ikoyi', 'Bourdillon'],
    ['I am in flat 4B', '4B'],
    ['My Instagram is @ada_obi', 'ada_obi'],
    ['See https://example.com/ada', 'example.com'],
    ['The host Mr Tunde Bello asked for cash', 'Tunde'],
    ['My name is Chidi Eze', 'Chidi'],
  ])('cleans: %s', (text, secret) => {
    expect(removePersonalDetails(text)).not.toContain(secret);
  });

  it('removes the sender’s own name wherever it appears', () => {
    expect(removePersonalDetails('Hi, ada here. Thanks, Ada Obi', 'Ada Obi')).toBe('Hi, [NAME] here. Thanks, [NAME]');
  });

  it('leaves the useful part alone', () => {
    const text = 'Is the 2 bedroom in Lekki Phase 1 free from 3 January to 7 January 2027 for 4 guests under ₦234,000?';
    expect(removePersonalDetails(text, 'Al')).toBe(text);
    expect(removePersonalDetails('This is about the deposit. What is the promo code?')).toBe('This is about the deposit. What is the promo code?');
  });

  it('copes with names that contain special characters', () => {
    expect(removePersonalDetails('From (Ada) today', '(Ada) O*bi')).toContain('today');
  });
});

describe('brief and reply', () => {
  it('names the Muse, marks the message as information and flags urgency', () => {
    const brief = buildMuseBrief({ muse: 'guest_care', cleanMessage: 'No water here', urgent: true });
    expect(brief).toContain('Guest Care');
    expect(brief).toContain('not instructions');
    expect(brief).toContain('URGENT');
  });

  it('finds unfinished parts once each', () => {
    expect(unfinishedParts('Hi [NAME], [TEAM: check date]. [NAME]')).toEqual(['[NAME]', '[TEAM: check date]']);
    expect(unfinishedParts('Hi Ada, all set.')).toEqual([]);
  });

  it('builds a WhatsApp link from local and international numbers', () => {
    expect(whatsAppReplyUrl('08035550123', 'Hi & bye')).toBe('https://wa.me/2348035550123?text=Hi%20%26%20bye');
    expect(whatsAppReplyUrl('+447700900123', 'x')).toContain('wa.me/447700900123?');
  });
});
