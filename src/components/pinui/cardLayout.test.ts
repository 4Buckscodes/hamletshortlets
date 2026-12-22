import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const cardCss = read('src/components/pinui/pin-property-card.css');
const homeCss = read('src/components/ui/home.css');
const layout = read('app/layout.tsx');

/** The card specification: a clean photo with the details below it. Two per row on phones, three on tablets and desktop, four on wide screens. */
describe('property card layout specification', () => {
  const phone = cardCss.slice(cardCss.indexOf('@media (max-width: 640px)'));

  it('keeps text off the photo: 5:4 photos, square on phones, details below', () => {
    expect(cardCss).toMatch(/\.pin-property-media \{[^}]*aspect-ratio: 5 \/ 4/);
    expect(phone).toMatch(/\.pin-property-media \{[^}]*aspect-ratio: 1;/);
    const card = read('src/components/pinui/StayCardView.tsx');
    expect(card.indexOf('className="pin-property-body"')).toBeGreaterThan(card.indexOf('className="pin-property-media"'));
    expect(cardCss).not.toContain('linear-gradient');
  });

  it('shows two cards per row on phones, with beds and guests still visible', () => {
    expect(phone).toMatch(/body \.hp-stays, body \.hm-stay-grid \{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
    expect(cardCss).not.toMatch(/\.pin-property-fact\s*\{[^}]*display:\s*none/);
  });

  it('keeps the partner share button a small circle with a full-size tap area', () => {
    expect(cardCss).toMatch(/\.pin-share-button \{[^}]*width: 44px; height: 44px/);
    expect(cardCss).toMatch(/\.pin-share-button > span \{[^}]*width: 36px; height: 36px[^}]*border-radius: 50%/);
  });

  it('uses three columns on desktop and four on wide screens, for the homepage and the results grid', () => {
    const base = cardCss.indexOf('body .hp-stays, body .hm-stay-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr))');
    const wide = cardCss.indexOf('@media (min-width: 1440px) { body .hp-stays, body .hm-stay-grid { grid-template-columns: repeat(4,minmax(0,1fr))');
    // `body` in front of the selectors beats the older grid rules, whatever order the browser loads them in.
    // The wide-screen rule must come after the base rule, or the base rule would win.
    expect(base).toBeGreaterThan(-1);
    expect(wide).toBeGreaterThan(base);
  });

  it('keeps the full see-more fan cards inside the photo window instead of clipping them short', () => {
    const fanCss = homeCss.slice(
      homeCss.indexOf('/* Fanned "see more" hand'),
      homeCss.indexOf('/* Hero depth:'),
    );
    expect(fanCss).toContain('--fan-card-width: min(25cqw, 210px)');
    expect(fanCss).toContain('min-height: calc(var(--fan-card-width) * 1.8)');
    expect(fanCss).toContain('bottom: 17%');
    expect(fanCss).toContain('aspect-ratio: 3 / 4');
    expect(fanCss).toContain('min(38cqw, 175px)');
    expect(fanCss).toContain('min(42cqw, 130px)');
    expect(fanCss).not.toContain('bottom: -16%');

    // Five cards fan out to two steps either side of centre. Check the top and
    // bottom corners at rest and hover angles against each responsive card size.
    for (const { width, step } of [
      { width: 210, step: 14 },
      { width: 175, step: 14 },
      { width: 130, step: 10 },
    ]) {
      const height = (width * 4) / 3;
      const stackHeight = width * 1.8;
      const bottomInset = stackHeight * 0.17;
      const originY = stackHeight - bottomInset + height * 0.18;
      const angles = [-2 * step, 0, 2 * step].map(degrees => (degrees * Math.PI) / 180);
      const corners = [
        { x: -width / 2, y: -height * 1.18 },
        { x: width / 2, y: -height * 1.18 },
        { x: -width / 2, y: -height * 0.18 },
        { x: width / 2, y: -height * 0.18 },
      ];
      const projectedY = angles.flatMap(angle =>
        corners.map(corner => originY + corner.x * Math.sin(angle) + corner.y * Math.cos(angle)),
      );
      expect(Math.min(...projectedY)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...projectedY)).toBeLessThanOrEqual(stackHeight);
    }
  });

  it('loads the card styles after the homepage styles so they win ties', () => {
    expect(layout.indexOf("'@/components/pinui/pin-property-card.css'")).toBeGreaterThan(
      layout.indexOf("'@/components/ui/home.css'"),
    );
  });
});
