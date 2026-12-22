import Link from 'next/link';
import { Check, Minus } from 'lucide-react';
import type { PublicStayRecord } from '@/lib/next-supabase';
import { getStayTrustChecks, getStayTrustStatus } from '@/lib/discovery';

/** HAMLET's own listings: each recorded check, stated plainly as done or not yet recorded. */
export function StayTrustPanel({ stay }: { stay: Pick<PublicStayRecord, 'status' | 'verification'> }) {
  const trust = getStayTrustStatus(stay);
  const checks = getStayTrustChecks(stay);
  return (
    <section className="hm-trust" aria-labelledby="stay-trust">
      <h2 id="stay-trust" className="hm-h3">
        {trust.verified ? 'Verified by HAMLET' : 'What HAMLET has checked'}
      </h2>
      <ul className="hm-trust-checks">
        {checks.map(check => (
          <li key={check.id} data-done={check.done ? 'true' : 'false'}>
            {check.done ? <Check size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}
            <span>
              {check.label}
              <small>{check.done ? 'Checked' : 'Not yet recorded'}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="hm-meta">
        {trust.verified
          ? 'All four checks are complete for this listing.'
          : 'HAMLET approved this listing to appear here. It earns the “Verified by HAMLET” badge once all four checks are recorded.'}{' '}
        <Link href="/safety#checks" className="hm-trust-link">What each check means</Link>
      </p>
    </section>
  );
}

/**
 * Listings HAMLET did not onboard itself (API feeds). HAMLET holds no check records for them, so this says what it
 * does do and that the badge is absent. It does not name the inventory source, by product decision.
 */
export function UncheckedStayNote() {
  return (
    <section className="hm-trust" aria-labelledby="stay-trust">
      <h2 id="stay-trust" className="hm-h3">Confirmed with you before you pay</h2>
      <p className="hm-body">
        HAMLET confirms availability, the final price and the terms with you before any payment.
      </p>
      <p className="hm-meta">
        This stay does not carry the “Verified by HAMLET” badge: our four checks have not been completed for it. <Link href="/safety#checks" className="hm-trust-link">What each check means</Link>
      </p>
    </section>
  );
}
