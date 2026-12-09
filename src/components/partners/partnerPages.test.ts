import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('partner Overview and Performance pages', () => {
  const overview = read('app/partners/page.tsx');
  const perf = read('app/partners/analytics/page.tsx');

  it('overview surfaces the three attention items and the payout check', () => {
    expect(overview).toContain('is_partner_payout_verified');
    expect(overview).toContain('Needs your attention');
    expect(overview).toContain('Fix and resubmit');
    expect(overview).toContain('Start verification');
  });

  it('performance shows the funnel and the payout-hold notice', () => {
    expect(perf).toContain('From a share to a stay');
    expect(perf).toContain('is_partner_payout_verified');
    expect(perf).toContain('Your eligible earnings are on hold');
  });

  it('page styles use kit tokens only (hex only as var fallback)', () => {
    for (const f of ['overview.css', 'performance.css']) {
      expect(read(`src/components/partners/${f}`)).not.toMatch(/(?<!, )#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
