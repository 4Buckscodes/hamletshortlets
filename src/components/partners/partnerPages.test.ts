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

describe('partner Bookings and Calendar pages', () => {
  const bookings = [
    'app/partners/bookings/page.tsx',
    'src/components/partners/PartnerRequestCard.tsx',
    'src/components/partners/BookingReplyDrawer.tsx',
    'src/components/partners/useBookingReplies.ts',
  ].map(read).join('\n');
  const calendar = read('app/partners/availability/page.tsx');

  it('bookings keeps every transition and opens on the emailed booking', () => {
    for (const s of ['Accept & request payment', 'Give 30 more minutes', "I&apos;m checking the dates", 'Record no-show', "get('booking')"]) {
      expect(bookings).toContain(s);
    }
    expect(bookings).toContain('transition_booking');
    expect(bookings).toContain('decide_payment_extension');
  });

  it('the overview and the booking page answer guests through the same code', () => {
    for (const page of ['app/partners/page.tsx', 'app/partners/bookings/page.tsx']) {
      expect(read(page)).toContain('useBookingReplies(db, load)');
      expect(read(page)).toContain('<PartnerRequestCard');
      expect(read(page)).not.toContain("rpc('transition_booking'");
    }
    // Dates are checked again before a payment hold opens.
    expect(bookings).toContain('get_unavailable_property_ids');
  });

  it('calendar keeps block/confirm RPCs and shows readiness and past blocks', () => {
    for (const s of ['add_property_availability_block', 'remove_property_availability_block', 'update_property_availability_settings', 'Calendar confirmed', 'Past blocks']) {
      expect(calendar).toContain(s);
    }
  });

  it('new stylesheets avoid raw hex colours', () => {
    for (const f of ['bookings.css', 'calendar.css', 'request-card.css']) {
      expect(read(`src/components/partners/${f}`)).not.toMatch(/(?<!, )#[0-9a-fA-F]{3,8}\b/);
    }
  });
});

describe('partner Deals, Earnings and Profile pages', () => {
  const deals = read('app/partners/deals/page.tsx');
  const earnings = read('app/partners/earnings/page.tsx');
  const profile = read('app/partners/profile/page.tsx');

  it('deals keeps offer, accept and withdraw behaviour', () => {
    for (const s of ['owner_agent_deal_offers', 'accept_owner_agent_deal_offer', 'Publish deal offer', 'Withdraw offer', 'Accept deal']) {
      expect(deals).toContain(s);
    }
  });

  it('deals stays hidden: no menu links, and its address goes to the overview', () => {
    for (const f of ['src/components/partners/PartnerDeskFrame.tsx', 'app/partners/partner-nav.tsx']) {
      expect(read(f)).not.toContain('/partners/deals');
    }
    expect(read('next.config.ts')).toContain("{ source: '/partners/deals', destination: '/partners', permanent: false }");
  });

  it('earnings keeps the ledger sums, hold notice and referral links', () => {
    for (const s of ['Pending payout', 'Awaiting stay completion', 'Payout verification is not yet complete', 'Copy guest link', 'Copy partner invite']) {
      expect(earnings).toContain(s);
    }
  });

  it('profile shows verification status next to the profile form', () => {
    for (const s of ['partner_applications', 'Payout verified', 'update_own_profile', 'Save partner profile']) {
      expect(profile).toContain(s);
    }
  });

  it('ledger stylesheet avoids raw hex colours', () => {
    expect(read('src/components/partners/ledger.css')).not.toMatch(/(?<!, )#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('phone and dark-mode pass', () => {
  it('the logo stems follow a theme token that exists in both themes', () => {
    expect(read('src/components/Logo.tsx')).toContain('--hm-logo-stem');
    const css = read('src/components/ui/hamlet-ui.css');
    expect(css.match(/--hm-logo-stem:/g)?.length).toBe(2);
  });
});
