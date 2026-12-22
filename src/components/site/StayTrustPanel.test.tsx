import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { UncheckedStayNote, StayTrustPanel } from './StayTrustPanel';

const all = { ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified' };
const render = (verification: Record<string, string>) =>
  renderToStaticMarkup(<StayTrustPanel stay={{ status: 'approved', verification } as never} />);

describe('StayTrustPanel', () => {
  it('claims verification only when all four checks are recorded', () => {
    const html = render(all);
    expect(html).toContain('>Verified by HAMLET</h2>');
    expect(html).not.toContain('Not yet recorded');
  });

  it('names the check that is missing without claiming the badge', () => {
    const html = render({ ...all, inspection: 'pending' });
    expect(html).not.toContain('>Verified by HAMLET</h2>');
    expect(html.match(/Not yet recorded/g)).toHaveLength(1);
    expect(html).toMatch(/Physical inspection<small>Not yet recorded/);
  });

  it('never presents a stay HAMLET did not onboard as checked by HAMLET', () => {
    const html = renderToStaticMarkup(<UncheckedStayNote />);
    expect(html).toContain('our four checks have not been completed for it');
    expect(html).not.toMatch(/partner|RayProp/i);
  });
});
