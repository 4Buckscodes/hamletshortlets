'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FormField, FIELD_INPUT_CLASS } from '@/components/forms/ProgressiveFormPrimitives';
import { Button, Card, StatusPill } from '@/components/ui';
import '@/components/partners/ledger.css';
import '@/components/partners/profile-desk.css';

type AssignmentRow = {
  property_id: string;
  access_role: string;
  scope: string | null;
  status: string;
  granted_at: string;
  properties?: { title?: string; area?: string; status?: string } | null;
};

export default function PartnerProfilePage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [, setRole] = useState('');
  const [partnerRole, setPartnerRole] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('not_submitted');
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Partner profile is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/profile');
      return;
    }

    const [profileRes, membershipRes, assignRes, verificationRes] = await Promise.all([
      db
        .from('profiles')
        .select('role,partner_role,referral_code,full_name,phone,company,account_status')
        .eq('id', user.id)
        .maybeSingle(),
      db.from('partner_network_memberships').select('status,primary_role').eq('user_id', user.id).maybeSingle(),
      db
        .from('property_access')
        .select('property_id,access_role,scope,status,granted_at,properties(title,area,status)')
        .eq('user_id', user.id)
        .order('granted_at', { ascending: false }),
      db.from('partner_applications').select('status').eq('applicant_id', user.id).order('submitted_at', { ascending: false }).limit(10),
    ]);
    const verificationRows = (verificationRes.data || []) as Array<{ status: string }>;
    setVerificationStatus(verificationRows.some(row => row.status === 'approved') ? 'approved' : String(verificationRows[0]?.status || 'not_submitted'));

    if (profileRes.data) {
      const profileRole = String(profileRes.data.role || 'guest');
      setRole(profileRole === 'admin' ? 'admin' : (profileRole === 'partner' || membershipRes.data?.status === 'active') && profileRes.data.account_status !== 'suspended' ? 'partner' : 'guest');
      setPartnerRole(String(profileRes.data.partner_role || 'Property partner'));
      setReferralCode(String(profileRes.data.referral_code || ''));
      setFullName(String(profileRes.data.full_name || ''));
      setPhone(String(profileRes.data.phone || ''));
      setCompany(String(profileRes.data.company || ''));
    }

    if (!assignRes.error) {
      setAssignments((assignRes.data || []) as unknown as AssignmentRow[]);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function savePartnerProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await db.rpc('update_own_profile', {
        next_full_name: fullName.trim(),
        next_phone: phone.trim() || null,
        next_company: company.trim() || null,
      });
      if (rpcError) throw new Error(rpcError.message);
      setNotice('Partner contact & business profile saved.');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not update partner profile.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main hm-workspace">
        <header className="pr-head">
          <p className="eyebrow">Profile &amp; payout</p>
          <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">
            The name behind <em>every stay.</em>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            The name guests see on your shares, your contact details, your payout verification and the properties you can act for.
          </p>
        </header>

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading partner profile…</p>
        ) : (
          <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
            <Card as="section" className="lg:col-span-5">
              <div className="pr-id">
                <span className="pr-avatar" aria-hidden="true">
                  {(fullName.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('') || 'P').toUpperCase()}
                </span>
                <div>
                  <strong>{fullName || 'Your name'}</strong>
                  <span>{company || partnerRole}</span>
                </div>
              </div>
              <StatusPill tone="info">{partnerRole}</StatusPill>
              {referralCode && (
                <p className="m-0 mt-2 text-xs text-ink-500">
                  Referral code: <strong className="font-mono text-ink-900">{referralCode}</strong>
                </p>
              )}

              <div className="pl-verify-line">
                <StatusPill tone={verificationStatus === 'approved' ? 'ok' : verificationStatus === 'pending' ? 'info' : 'warn'}>
                  {verificationStatus === 'approved' ? 'Payout verified' : verificationStatus === 'pending' ? 'Verification under review' : verificationStatus === 'needs_correction' ? 'Verification needs an update' : 'Not yet verified'}
                </StatusPill>
                {verificationStatus !== 'approved' && (
                  <Button href="/partners/apply/form" variant="ghost" size="sm">
                    {verificationStatus === 'pending' ? 'View verification' : 'Verify before payout'}
                  </Button>
                )}
              </div>

              <form onSubmit={savePartnerProfile} className="mt-5 space-y-4">
                <FormField label="Full name">
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      required
                      minLength={2}
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  )}
                </FormField>

                <FormField label="Phone number">
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      type="tel"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  )}
                </FormField>

                <FormField label="Company / trading name">
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      value={company}
                      onChange={e => setCompany(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  )}
                </FormField>

                {error && <p role="alert" className="hm-notice hm-notice-bad">{error}</p>}
                {notice && <p role="status" className="hm-notice hm-notice-ok">{notice}</p>}

                <Button type="submit" block disabled={saving}>
                  {saving ? 'Saving…' : 'Save partner profile'}
                </Button>
              </form>
            </Card>

            <div className="pr-right lg:col-span-7">
            <Card as="section" id="payout-card" className="pr-payout">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">Payout</h2>
              <p>
                {verificationStatus === 'approved'
                  ? 'Your identity and payout details are verified. Approved payouts are sent to the bank account you gave HAMLET during verification.'
                  : verificationStatus === 'pending'
                    ? 'Your verification is under review. Payouts can be approved once it is accepted.'
                    : 'HAMLET pays out to the bank account you give during identity verification. Complete it before your first payout so nothing waits on paperwork.'}
              </p>
              <div className="pr-payout-row">
                <StatusPill tone={verificationStatus === 'approved' ? 'ok' : verificationStatus === 'pending' ? 'info' : 'warn'}>
                  {verificationStatus === 'approved' ? 'Verified' : verificationStatus === 'pending' ? 'Under review' : verificationStatus === 'needs_correction' ? 'Needs an update' : 'Not yet verified'}
                </StatusPill>
                <Button href="/partners/earnings" variant="ghost" size="sm">See earnings</Button>
              </div>
            </Card>
            <Card as="section">
              <h2 className="serif m-0 text-2xl font-medium text-ink-900">
                Property assignments ({assignments.length})
              </h2>

              {assignments.length > 0 ? (
                <div className="pl-assign">
                  {assignments.map(a => (
                    <div
                      key={`${a.property_id}-${a.access_role}`}
                      className="pl-assign-row"
                    >
                      <div>
                        <strong className="text-sm text-ink-900">
                          {a.properties?.title || a.property_id}
                        </strong>
                        <p className="m-0 mt-0.5 text-ink-500">
                          {a.properties?.area || 'Lagos'} · Access role:{' '}
                          <strong className="text-ink-800">{a.access_role}</strong>
                          {a.scope ? ` · ${a.scope}` : ''}
                        </p>
                      </div>
                      <StatusPill tone={a.status === 'active' ? 'ok' : 'neutral'}>{a.status}</StatusPill>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="pl-empty">
                  <p>No property assignments yet. Submit a listing to create your first owner or manager assignment.</p>
                  <Button href="/partners/properties/new" size="sm">Add a new listing</Button>
                </div>
              )}
            </Card>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
