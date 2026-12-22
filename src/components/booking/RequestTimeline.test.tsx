import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import RequestTimeline, { requestSteps } from './RequestTimeline';

describe('RequestTimeline', () => {
  it('shows sent, partner reply, 2 hours to pay, then confirmed for HAMLET stays', () => {
    expect(requestSteps(false).map(step => step.title)).toEqual([
      'Request sent', 'Partner replies', '2 hours to pay', 'Stay confirmed',
    ]);
  });

  it('promises no payment timer, and names no partner, where HAMLET confirms the price first', () => {
    const html = renderToStaticMarkup(<RequestTimeline priceNeedsConfirmation />);
    expect(html).not.toMatch(/hours|partner/i);
    expect(html).toContain('HAMLET confirms');
  });

  it('marks only the first step done and the second as the current one', () => {
    const html = renderToStaticMarkup(<RequestTimeline />);
    expect(html.match(/data-state="done"/g)).toHaveLength(1);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });
});
