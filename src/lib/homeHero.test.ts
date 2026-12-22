import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const home = read('app/v0-home-experience.tsx');
const css = read('src/components/ui/home.css');

describe('homepage top: search first, stays straight after', () => {
  it('keeps the top short: one heading line, then the search, then the stays', () => {
    const heroAt = home.indexOf('className="hp-hero hp-hero-compact"');
    const searchAt = home.indexOf('className="hp-search"');
    const staysAt = home.indexOf('className="hp-section hp-listings"');
    expect(heroAt).toBeGreaterThan(-1);
    expect(searchAt).toBeGreaterThan(heroAt);
    expect(staysAt).toBeGreaterThan(searchAt);
    // No big photo, intro paragraph or button row between the heading and the search.
    const top = home.slice(heroAt, searchAt);
    expect(top).not.toContain('<img');
    expect(top).not.toContain('hp-lede');
    expect(top).not.toContain('hp-actions');
  });

  it('follows the stays with the three promises, then the areas', () => {
    const staysAt = home.indexOf('className="hp-section hp-listings"');
    const promisesAt = home.indexOf('className="hp-section hp-belief"');
    const areasAt = home.indexOf('aria-label="Lagos neighbourhoods"');
    expect(promisesAt).toBeGreaterThan(staysAt);
    expect(areasAt).toBeGreaterThan(promisesAt);
  });

  it('puts no extra title between the search and the stays', () => {
    const between = home.slice(home.indexOf('className="hp-search"'), home.indexOf('className="hp-section hp-listings"'));
    expect(between).not.toContain('live-title');
    expect(home).not.toContain('Find somewhere that feels right.');
  });

  it('gives each visitor a different set of partner stays instead of always the same first ones', () => {
    expect(home).toContain("from '@/lib/shuffle'");
    expect(home).toContain('shufflePinningFirst(rayPropStays');
    expect(home).toContain('shufflePinningFirst(featuredStays');
  });

  it('offers featured quick links between the stays that only use filters the stays page already understands', () => {
    // They sit between the stays as plain text links, not as a row of buttons above them.
    expect(home).toContain('hp-stays-link');
    expect(home).not.toContain('HomeFeaturedLinks');
    const links = readFileSync(resolve(process.cwd(), 'src/lib/featuredLinks.ts'), 'utf8');
    for (const query of ['checkIn=', 'sort=newest', 'type=3_plus_bed', 'maxPrice=100000', 'type=studio', 'side=island', 'side=mainland']) {
      expect(links).toContain(query);
    }
  });

  it('keeps the search button inside its fields (no hover scale poking past the edges)', () => {
    expect(css).toMatch(/\.hp-search-submit \{ transform: none !important; \}/);
  });
});
