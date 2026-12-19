'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { Button, Card } from '@/components/ui';
import '@/components/partners/ledger.css';
import '@/components/partners/earnings-desk.css';

type PartnerBookingRow = {
  id: string;
  reference: string;
  accommodation_subtotal: number;
  owner_agent_deal_commission_ngn?: number | null;
  mandatory_charges: Array<{ label?: string; amount?: number }> | null;
  status: string;
  check_in: string;
  check_out: string;
  properties?: { title?: string } | null;
};

type DealPayoutRow = {
  id: string;
  booking_id: string;
  amount: number;
  status: string;
  payout_status: string | null;
  record_type: string;
  description: string;
  created_at: string;
  bookings?: { reference?: string; status?: string } | null;
};

type CommissionRow = {
  id: string;
  booking_id: string;
  booking_reference: string;
  reward_amount_ngn: number;
  payout_status: string;
  created_at: string;
};

export default function PartnerEarningsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [role, setRole] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedGuest, setCopiedGuest] = useState(false);
  const [bookings, setBookings] = useState<PartnerBookingRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);
  const [dealPayouts, setDealPayouts] = useState<DealPayoutRow[]>([]);
  const [verificationStatus, setVerificationStatus] = useState('not_submitted');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Earnings data is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/earnings');
      return;
    }

    const [{ data: profile }, { data: membership }, { data: verificationRows }] = await Promise.all([
      db.from('profiles').select('role,referral_code,account_status').eq('id', user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
      db.from('partner_applications').select('status').eq('applicant_id', user.id).order('submitted_at', { ascending: false }).limit(10),
    ]);
    setVerificationStatus(verificationRows?.some(row => row.status === 'approved') ? 'approved' : String(verificationRows?.[0]?.status || 'not_submitted'));

    const profileRole = String(profile?.role || 'guest');
    const userRole = profileRole === 'admin' ? 'admin' :
      (profileRole === 'partner' || membership?.status === 'active') && profile?.account_status !== 'suspended' ? 'partner' : 'guest';
    setRole(userRole);
    // Ensure referral code exists for active partners
    let activeCode = String(profile?.referral_code || '');
    if (!activeCode && userRole === 'partner') {
      const { data: ensured } = await db.rpc('ensure_my_referral_code');
      if (typeof ensured === 'string') activeCode = ensured;
    }
    setReferralCode(activeCode);

    if (userRole !== 'partner' && userRole !== 'admin') {
      setLoading(false);
      return;
    }

    const [bookingsRes, commRes, dealPayoutRes] = await Promise.all([
      db
        .from('bookings')
        .select(
          'id,reference,accommodation_subtotal,owner_agent_deal_commission_ngn,mandatory_charges,status,check_in,check_out,properties(title)',
        )
        .in('status', ['confirmed', 'completed'])
        .order('created_at', { ascending: false }),
      db
        .from('partner_referral_rewards')
        .select('id,booking_id,booking_reference,reward_amount_ngn,payout_status,created_at')
        .eq('referrer_partner_id', user.id)
        .order('created_at', { ascending: false }),
      db
        .from('booking_payment_records')
        .select('id,booking_id,amount,status,payout_status,record_type,description,created_at,bookings(reference,status)')
        .eq('beneficiary_user_id', user.id)
        .in('record_type', ['owner_agent_deal_commission', 'closing_agent_commission', 'partner_commission'])
        .order('created_at', { ascending: false }),
    ]);

    if (!bookingsRes.error) {
      setBookings((bookingsRes.data || []) as unknown as PartnerBookingRow[]);
    }
    if (!commRes.error) {
      setCommissions((commRes.data || []) as CommissionRow[]);
    }
    if (!dealPayoutRes.error) {
      setDealPayouts((dealPayoutRes.data || []) as unknown as DealPayoutRow[]);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const sumCharges = (row: PartnerBookingRow) =>
    (row.mandatory_charges || []).reduce(
      (s, ch) => s + Number(ch?.amount || 0),
      0,
    );

  const completedOwnerGross = bookings
    .filter(b => b.status === 'completed')
    .reduce(
      (sum, b) => sum + Math.max(0, Number(b.accommodation_subtotal || 0) - Number(b.owner_agent_deal_commission_ngn || 0)) + sumCharges(b),
      0,
    );

  const projectedConfirmedOwnerGross = bookings
    .filter(b => b.status === 'confirmed')
    .reduce(
      (sum, b) => sum + Math.max(0, Number(b.accommodation_subtotal || 0) - Number(b.owner_agent_deal_commission_ngn || 0)) + sumCharges(b),
      0,
    );

  const settledCommissions = commissions
    .filter(c => c.payout_status === 'paid' || c.payout_status === 'settled')
    .reduce((sum, c) => sum + Number(c.reward_amount_ngn || 0), 0)
    + dealPayouts.filter(p => p.payout_status === 'paid' || p.status === 'settled')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const activeDealPayouts = dealPayouts.filter(p => !['reversed', 'void'].includes(String(p.payout_status || '').toLowerCase()));
  const contingentDealPayouts = activeDealPayouts
    .filter(p => p.record_type === 'owner_agent_deal_commission' && p.bookings?.status !== 'completed')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingDealPayouts = activeDealPayouts
    .filter(p => p.bookings?.status === 'completed' && ['pending', 'approved'].includes(String(p.payout_status || 'pending').toLowerCase()))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingCommissions = commissions
    .filter(c => !['paid', 'settled', 'reversed', 'void', 'activated_no_payout', 'withheld'].includes(c.payout_status))
    .reduce((sum, c) => sum + Number(c.reward_amount_ngn || 0), 0)
    + pendingDealPayouts;

  function copyReferralLink() {
    if (!referralCode) return;
    const url = `${window.location.origin}/partners/apply?ref=${encodeURIComponent(referralCode)}`;
    void navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function copyGuestReferralLink() {
    if (!referralCode) return;
    const url = `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;
    void navigator.clipboard.writeText(url);
    setCopiedGuest(true);
    window.setTimeout(() => setCopiedGuest(false), 2000);
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <header className="ed-head">
          <div>
            <p className="eyebrow">Earnings &amp; referrals</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Paid for the stays <em>you share.</em>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-600">
              Bookings, referrals and payouts in one clean ledger: what you have earned, what is waiting on a completed stay, and what has been paid.
            </p>
          </div>
          <div className="ed-head-actions">
            <Button variant="ghost" href="/partners/profile">Payout settings</Button>
            <Button href="/partners/marketing">Share your stay</Button>
          </div>
        </header>

        {error && (
          <p role="alert" className="hm-notice hm-notice-bad mt-5">
            {error}
          </p>
        )}

        {!loading && role === 'partner' && verificationStatus !== 'approved' && (
          <div className="hm-notice hm-notice-warn pl-verify mt-5">
            <div>
              <p className="pl-verify-title">
                {verificationStatus === 'pending' ? 'Identity verification is under review' :
                  verificationStatus === 'needs_correction' ? 'Identity verification needs an update' :
                  'Payout verification is not yet complete'}
              </p>
              <p className="pl-verify-copy">
                Your workspace, property submissions and earnings remain available. Identity verification is only required before HAMLET can approve a payout.
              </p>
            </div>
            <Button href="/partners/apply/form" variant="ghost" size="sm">
              {verificationStatus === 'pending' ? 'View verification' : 'Verify before payout'}
            </Button>
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading ledger…</p>
        ) : (
          <div className="mt-8 space-y-6">
            <div className="ed-grid">
              <section className="ed-balance" aria-label="Pending payout">
                <p className="ed-label">Pending payout</p>
                <p className="ed-amount">₦{pendingCommissions.toLocaleString('en-NG')}</p>
                <p className="ed-sub">
                  {pendingCommissions > 0
                    ? 'From completed stays. Once your identity is verified, HAMLET approves the payout to the bank account on your profile.'
                    : 'Nothing is waiting right now. When a guest completes a stay you shared, your share moves here automatically.'}
                </p>
                <div className="ed-mini">
                  <div><span>Paid and settled</span><strong>₦{settledCommissions.toLocaleString('en-NG')}</strong></div>
                  {role === 'partner' && <div><span>Completed stay settlement</span><strong>₦{completedOwnerGross.toLocaleString('en-NG')}</strong></div>}
                  {role === 'partner' && <div><span>Confirmed, not yet complete</span><strong>₦{projectedConfirmedOwnerGross.toLocaleString('en-NG')}</strong></div>}
                </div>
              </section>
              {referralCode && (
                <aside className="ed-referral" aria-label="Refer a partner">
                  <h2>Good taste is <em>better shared.</em></h2>
                  <p>Know an owner or agent with a stay worth shouting about? Invite them with your code. 2.5% · 90-day window.</p>
                  <div className="ed-code"><span>Your referral code</span><strong>{referralCode}</strong></div>
                  <div className="ed-ref-actions">
                    <button type="button" onClick={copyGuestReferralLink}>
                      {copiedGuest ? <><Check className="h-4 w-4 shrink-0" /> Guest link copied</> : <><Copy className="h-4 w-4 shrink-0" /> Copy guest link</>}
                    </button>
                    <button type="button" onClick={copyReferralLink}>
                      {copied ? <><Check className="h-4 w-4 shrink-0" /> Partner link copied</> : <><Copy className="h-4 w-4 shrink-0" /> Copy partner invite</>}
                    </button>
                  </div>
                </aside>
              )}
            </div>
            {contingentDealPayouts > 0 && (
              <p className="hm-notice hm-notice-warn" role="status">
                <span>
                  <strong>Awaiting stay completion:</strong> ₦{contingentDealPayouts.toLocaleString('en-NG')} in owner-agent deal commissions is recorded against bookings that have not completed. These amounts are not included in pending payout.
                </span>
              </p>
            )}

            <Card as="section">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Agent commission ledger ({dealPayouts.length})
              </h2>
              {dealPayouts.length > 0 ? (
                <div className="pl-rows">
                  {dealPayouts.map(item => (
                    <div key={item.id} className="pl-row">
                      <div>
                        <strong className="font-mono text-ink-900">{item.bookings?.reference || item.booking_id}</strong>
                        <p className="m-0 mt-1 text-ink-600">
                          {item.record_type === 'owner_agent_deal_commission' ? 'Owner-agent deal' :
                            item.record_type === 'closing_agent_commission' ? 'Standard closing-agent commission' : 'Partner commission'}
                        </p>
                        <p className="m-0 text-ink-500">{item.description}</p>
                      </div>
                      <div className="text-right">
                        <strong className="font-mono text-sm text-ink-900">₦{Number(item.amount || 0).toLocaleString('en-NG')}</strong>
                        <span className="pl-status">
                          {item.bookings?.status !== 'completed' && item.record_type === 'owner_agent_deal_commission' ? 'awaiting stay completion' : item.payout_status || item.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="pl-none">No agent commission allocations recorded yet.</p>}
            </Card>

            <Card as="section">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Commission & referral ledger entries ({commissions.length})
              </h2>
              {commissions.length > 0 ? (
                <div className="pl-rows">
                  {commissions.map(item => (
                    <div
                      key={item.id}
                      className="pl-row"
                    >
                      <div>
                        <strong className="font-mono text-ink-900">
                          {item.booking_reference}
                        </strong>{' '}
                        · 2.5% direct partner referral
                        <p className="m-0 text-ink-500">
                          Recorded {new Date(item.created_at).toLocaleDateString('en-NG')}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="font-mono text-sm text-ink-900">
                          ₦{Number(item.reward_amount_ngn || 0).toLocaleString('en-NG')}
                        </strong>
                        <span className="pl-status">
                          {item.payout_status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="pl-none">
                  No closing-agent or referral commission ledger entries recorded yet.
                </p>
              )}
            </Card>

            <ol className="ed-steps" aria-label="How payouts work">
              <li><strong>Guest completes the stay</strong><span>HAMLET collects the payment and confirms the booking.</span></li>
              <li><strong>Your share is queued</strong><span>It moves to pending payout in this ledger.</span></li>
              <li><strong>Money lands</strong><span>Sent to the bank account on your profile, then marked paid here.</span></li>
            </ol>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
