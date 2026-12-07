'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Check } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { PartnerNav } from '../partner-nav';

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
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Earnings & Referrals</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
              Partner ledger
            </h1>
          </div>
          {(role === 'partner' || role === 'admin') && (
            <PartnerNav current="earnings" />
          )}
        </div>

        {error && (
          <p className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">
            {error}
          </p>
        )}

        {!loading && role === 'partner' && verificationStatus !== 'approved' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white p-4">
            <div>
              <p className="m-0 text-sm font-semibold text-ink-900">
                {verificationStatus === 'pending' ? 'Identity verification is under review' :
                  verificationStatus === 'needs_correction' ? 'Identity verification needs an update' :
                  'Payout verification is not yet complete'}
              </p>
              <p className="m-0 mt-1 max-w-2xl text-xs leading-relaxed text-ink-600">
                Your workspace, property submissions and earnings remain available. Identity verification is only required before HAMLET can approve a payout.
              </p>
            </div>
            <Link href="/partners/apply/form" className="secondary-button min-h-[40px] text-xs">
              {verificationStatus === 'pending' ? 'View verification' : 'Verify before payout'}
            </Link>
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading ledger…</p>
        ) : (
          <div className="mt-8 space-y-6">
            <div className={`grid gap-3.5 ${role === 'admin' ? 'sm:grid-cols-2' : 'sm:grid-cols-4'}`}>
              {role === 'partner' && <>
              <div className="rounded-2xl border border-ink-100 bg-white p-4">
                <p className="m-0 text-xs font-semibold text-ink-500">
                  Completed managed-property settlement (accommodation + charges)
                </p>
                <p className="m-0 mt-1 font-mono text-2xl font-extrabold text-emerald-800">
                  ₦{completedOwnerGross.toLocaleString('en-NG')}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-100 bg-white p-4">
                <p className="m-0 text-xs font-semibold text-ink-500">
                  Projected managed-property settlement
                </p>
                <p className="m-0 mt-1 font-mono text-2xl font-extrabold text-ink-900">
                  ₦{projectedConfirmedOwnerGross.toLocaleString('en-NG')}
                </p>
              </div>
              </>}
              <div className="rounded-2xl border border-ink-100 bg-white p-4">
                <p className="m-0 text-xs font-semibold text-ink-500">
                  Pending payout (completed stays)
                </p>
                <p className="m-0 mt-1 font-mono text-2xl font-extrabold text-brass-700">
                  ₦{pendingCommissions.toLocaleString('en-NG')}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-100 bg-white p-4">
                <p className="m-0 text-xs font-semibold text-ink-500">
                  Reconciled commissions paid
                </p>
                <p className="m-0 mt-1 font-mono text-2xl font-extrabold text-ink-900">
                  ₦{settledCommissions.toLocaleString('en-NG')}
                </p>
              </div>
            </div>
            {contingentDealPayouts > 0 && (
              <p className="m-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                <strong>Awaiting stay completion:</strong> ₦{contingentDealPayouts.toLocaleString('en-NG')} in owner-agent deal commissions is recorded against bookings that have not completed. These amounts are not included in pending payout.
              </p>
            )}

            {referralCode && (
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-ink-200 bg-white p-6">
                <div>
                  <span className="text-[11px] font-extrabold text-brass-700">
                    Your Partner Referral Code (2.5% · 90-day window)
                  </span>
                  <p className="m-0 mt-1 font-mono text-2xl font-extrabold text-ink-900">
                    {referralCode}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyGuestReferralLink}
                    className="secondary-button min-h-[46px]"
                  >
                    {copiedGuest ? <><Check className="h-4 w-4 shrink-0 text-emerald-700" /> Guest link copied</> : <><Copy className="h-4 w-4 shrink-0" /> Copy guest link</>}
                  </button>
                  <button
                    type="button"
                    onClick={copyReferralLink}
                    className="secondary-button min-h-[46px]"
                  >
                    {copied ? <><Check className="h-4 w-4 shrink-0 text-emerald-700" /> Partner link copied</> : <><Copy className="h-4 w-4 shrink-0" /> Copy partner invite</>}
                  </button>
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-ink-100 bg-white p-6">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Agent commission ledger ({dealPayouts.length})
              </h2>
              {dealPayouts.length > 0 ? (
                <div className="mt-4 divide-y divide-ink-100 text-xs">
                  {dealPayouts.map(item => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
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
                        <span className="ml-2 rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-bold text-ink-700">
                          {item.bookings?.status !== 'completed' && item.record_type === 'owner_agent_deal_commission' ? 'awaiting stay completion' : item.payout_status || item.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 text-xs text-ink-500">No agent commission allocations recorded yet.</p>}
            </section>

            <section className="rounded-3xl border border-ink-100 bg-white p-6">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Commission & referral ledger entries ({commissions.length})
              </h2>
              {commissions.length > 0 ? (
                <div className="mt-4 divide-y divide-ink-100 text-xs">
                  {commissions.map(item => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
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
                        <span className="ml-2 rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-bold text-ink-700">
                          {item.payout_status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-ink-500">
                  No closing-agent or referral commission ledger entries recorded yet.
                </p>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
