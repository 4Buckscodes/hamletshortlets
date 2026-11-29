import { describe, expect, it } from 'vitest';
import {
  CONCIERGE_FACTS, MAX_QUESTION_LENGTH, buildConciergeReply, createRateLimiter, detectHandoff,
  handoffAnswer, renderListingsForPrompt, selectListings, type ConciergeListing,
} from './horatioConcierge';

const listing = (over: Partial<ConciergeListing>): ConciergeListing => ({
  id: 'p1', title: 'Quiet 2-bed in Lekki', area: 'Lekki Phase 1', property_type: 'Apartment', guest_nightly_ngn: 120_000,
  cleaning_fee: 15_000, bedrooms: 2, bathrooms: 2, capacity: 4, amenities: ['Wi-Fi', 'Generator'], trust_label: 'Verified', first_available_date: null, ...over,
});
const stays = [
  listing({}),
  listing({ id: 'p2', title: 'Yaba studio', area: 'Yaba', bedrooms: 1, guest_nightly_ngn: 50_000, amenities: ['Wi-Fi'] }),
  listing({ id: 'p3', title: 'Ikoyi penthouse', area: 'Ikoyi', bedrooms: 3, guest_nightly_ngn: 400_000, amenities: ['Pool', 'Generator'] }),
];

describe('concierge handoff', () => {
  it('sends money, safety and dispute topics to a person without the model', () => {
    expect(detectHandoff('I was charged twice, I want a refund')).toBe('money');
    expect(detectHandoff('there was a break-in, I am scared. police?')).toBe('safety');
    expect(detectHandoff('this is a scam, I will sue')).toBe('dispute');
    expect(detectHandoff('do you have a 2 bed in Lekki with a generator?')).toBeNull();
  });
  it('never promises a refund and always points to a person', () => {
    const { answer, links } = handoffAnswer('money');
    expect(answer).not.toMatch(/will (get|receive) (a )?refund/i);
    expect(answer).toContain('hello@hamlet.rest');
    expect(links.some(l => l.to === '/contact')).toBe(true);
    expect(handoffAnswer('safety').answer).toContain('112');
  });
});

describe('concierge retrieval', () => {
  it('ranks listings by area, amenity and bedroom match', () => {
    expect(selectListings('2 bedroom in Lekki with generator', stays)[0].id).toBe('p1');
    expect(selectListings('somewhere in Yaba', stays)[0].id).toBe('p2');
    expect(selectListings('pool', stays)[0].id).toBe('p3');
  });
  it('never puts owner rates in the prompt', () => {
    const text = renderListingsForPrompt(stays);
    expect(text).toContain('service fee included');
    expect(text).not.toMatch(/nightly_rate|owner/i);
  });
});

describe('concierge reply validation', () => {
  it('builds links only from listings it offered and drops invented ids', () => {
    const reply = buildConciergeReply({ answer: 'Try this one.', recommended_listing_ids: ['p1', 'made-up', 'p1', 'p3'], handoff: false }, stays.slice(0, 2));
    expect(reply.links.map(l => l.to)).toEqual(['/stays/p1']);
  });
  it('adds a contact link on handoff and clamps answer length', () => {
    const reply = buildConciergeReply({ answer: 'x'.repeat(5000), recommended_listing_ids: [], handoff: true }, stays);
    expect(reply.answer.length).toBe(900);
    expect(reply.links.at(-1)?.to).toBe('/contact');
  });
  it('ignores malformed model output', () => {
    expect(buildConciergeReply({ answer: 42, recommended_listing_ids: 'p1' }, stays)).toEqual({ answer: '', links: [], handoff: false });
  });
});

describe('concierge guardrails', () => {
  it('states the facts it may rely on and bounds the question', () => {
    expect(CONCIERGE_FACTS.join(' ')).toMatch(/pay nothing until the host accepts/i);
    expect(MAX_QUESTION_LENGTH).toBeLessThanOrEqual(1000);
  });
  it('rate limits per key within the window', () => {
    let clock = 0;
    const allow = createRateLimiter(2, 1000, () => clock);
    expect([allow('a'), allow('a'), allow('a'), allow('b')]).toEqual([true, true, false, true]);
    clock = 1500;
    expect(allow('a')).toBe(true);
  });
});
