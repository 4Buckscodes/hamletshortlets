import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const cardCss = read('src/components/pinui/pin-property-card.css');
const homeCss = read('src/components/ui/home.css');
const layout = read('app/layout.tsx');

/** The card specification: compact portrait cards, two per row on phones, three on tablets and desktop, four on wide screens. */
describe('property card layout specification', () => {
  it('uses a portrait 3:4 image on desktop and a slightly shorter 4:5 image on phones and tablets', () => {
    expect(cardCss).toMatch(/\.pin-property-media\s*\{[^}]*aspect-ratio:\s*3 \/ 4/);
    const compact = cardCss.slice(cardCss.indexOf('@media(max-width:1024px) {\n  .pin-property-media'));
    expect(compact).toMatch(/\.pin-property-media\s*\{[^}]*aspect-ratio:\s*4 \/ 5/);
  });

  it('shows two cards per row on phones and three on tablets, with the extra facts tucked away', () => {
    expect(cardCss).toMatch(/@media\(max-width:1024px\) \{\n {2}body \.hp-stays, body \.hm-stay-grid \{[^}]*repeat\(3,minmax\(0,1fr\)\)/);
    const phone = cardCss.slice(cardCss.indexOf('@media(max-width:640px)'));
    expect(phone).toMatch(/body \.hp-stays, body \.hm-stay-grid \{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
    expect(cardCss).toMatch(/\.pin-property-divider, \.pin-property-facts \{ display: none; \}/);
    expect(homeCss).not.toMatch(/\.hp-stays \.pin-property-card\s*\{[^}]*width:\s*calc\(100% - 28px\)/);
  });

  it('uses three columns on desktop and four on wide screens, for the homepage and the results grid', () => {
    expect(cardCss).toMatch(/\.hp-stays\s*\{[^}]*repeat\(3,minmax\(0,1fr\)\)/);
    expect(cardCss).toMatch(/\.hm-stay-grid\s*\{[^}]*repeat\(3,minmax\(0,1fr\)\)/);
    const wide = cardCss.match(/@media\(min-width:1440px\)\s*\{([^}]*\{[^}]*\})\s*\}/)?.[1] ?? '';
    expect(wide).toContain('body .hp-stays, body .hm-stay-grid');
    expect(wide).toContain('repeat(4,minmax(0,1fr))');
    // `body` in front of the selectors beats the older grid rules in hamlet-ui.css and home.css, whatever order the browser loads them in.
    // The wide-screen rule must come after the base rules, or the base rule would win.
    expect(cardCss.indexOf('@media(min-width:1440px)')).toBeGreaterThan(cardCss.indexOf('body .hm-stay-grid {'));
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
