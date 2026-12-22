'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, LifeBuoy, Building2, ShieldCheck } from 'lucide-react';
import { paymentWindowClosed } from '@/lib/bookingNextStep';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FormField } from '@/components/forms/ProgressiveFormPrimitives';
import { AccountNav } from './account-nav';

interface ProfileSummary {
  id: string;
  full_name: string | null;
  phone: string | null;
  company: string | null;
  role: string;
  account_status: string | null;
}

export default function GuestAccountOverviewPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [partnerMembershipActive, setPartnerMembershipActive] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [bookingCount, setBookingCount] = useState(0);
  const [awaitingPaymentCount, setAwaitingPaymentCount] = useState(0);
  const [openIssueCount, setOpenIssueCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Account access is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: auth } = await db.auth.getSession();
    const user = auth.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/account');
      return;
    }
    setEmail(user.email || '');

    const [profileRes, membershipRes, bookingsRes, issuesRes] = await Promise.all([
      db
        .from('profiles')
        .select('id,full_name,phone,company,role,account_status')
        .eq('id', user.id)
        .maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
      db.from('bookings').select('id,status,payment_deadline').eq('guest_id', user.id),
      db.from('booking_issues').select('id,status').eq('reporter_id', user.id),
    ]);
    setPartnerMembershipActive(membershipRes.data?.status === 'active' && profileRes.data?.account_status !== 'suspended');

    if (profileRes.data) {
      const p = profileRes.data as ProfileSummary;
      setProfile(p);
      setFullName(p.full_name || '');
      setPhone(p.phone || '');
      setCompany(p.company || '');
    }
    const bookings = bookingsRes.data ?? [];
    setBookingCount(bookings.length);
    setAwaitingPaymentCount(
      // A booking whose payment time has run out can no longer be paid, so it is not a next step.
      bookings.filter(b => b.status === 'awaiting_payment' && !paymentWindowClosed(b.payment_deadline, Date.now())).length,
    );
    const issues = issuesRes.data ?? [];
    setOpenIssueCount(
      issues.filter(i => !['resolved', 'closed'].includes(String(i.status))).length,
    );
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db) return;
    if (fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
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
      setNotice('Your profile details have been updated.');
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Could not update your profile.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />

      <main className="hm-main" style={{ flex: 1 }}>
        <section className="hm-band hm-band-arrive" aria-labelledby="account-title">
          <div className="hm-shell hm-band-inner">
            <div className="hm-band-row">
              <div className="hm-band-copy">
                <p className="hm-label">Guest account</p>
                <h1 id="account-title" className="hm-display" style={{ fontSize: 'clamp(40px, 5.4vw, 72px)' }}>
                  {fullName ? `Welcome, ${fullName.split(' ')[0]}.` : 'Your account,'}
                  <br />
                  <em>{fullName ? 'Good to see you.' : 'all in one place.'}</em>
                </h1>
              </div>
              <Link href="/stays" className="hm-btn hm-btn-lime">
                Find a new stay
              </Link>
            </div>
            <AccountNav current="overview" />
          </div>
        </section>
        <div className="hm-shell hm-section-tight hm-account">

        {loading ? (
          <p role="status" className="mt-8 text-sm text-ink-600">
            Loading your account…
          </p>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {awaitingPaymentCount > 0 && (
                <div className="hm-card hm-card-pad" style={{ display: 'grid', gap: 10, borderColor: 'var(--hm-info)' }}>
                  <p className="hm-label">Next step</p>
                  <h2 className="hm-h3">
                    {awaitingPaymentCount === 1 ? 'A partner accepted your request.' : `${awaitingPaymentCount} requests were accepted.`}
                  </h2>
                  <p className="hm-body">Pay within 2 hours of acceptance to keep the dates. Your booking shows the exact deadline, time left and total.</p>
                  <Link href="/account/bookings" className="hm-btn hm-btn-primary" style={{ justifySelf: 'start' }}>
                    Review and pay
                  </Link>
                </div>
              )}

              {/* Quick Summary Cards */}
              <div className="hm-account-stats">
                <Link
                  href="/account/bookings"
                  className="hm-admin-tile"
                >
                  <CalendarDays className="h-5 w-5 text-ink-800" aria-hidden="true" />
                  <p className="m-0 mt-3 hm-money text-2xl font-extrabold text-ink-900">
                    {bookingCount}
                  </p>
                  <p className="m-0 mt-0.5 text-xs font-semibold text-ink-500">
                    All bookings
                  </p>
                </Link>

                <Link
                  href="/account/bookings"
                  className="hm-admin-tile"
                >
                  <ShieldCheck className="h-5 w-5 text-emerald-700" />
                  <p className="m-0 mt-3 hm-money text-2xl font-extrabold text-ink-900">
                    {awaitingPaymentCount}
                  </p>
                  <p className="m-0 mt-0.5 text-xs font-semibold text-ink-500">
                    Awaiting payment
                  </p>
                </Link>

                <Link
                  href="/account/issues"
                  className="hm-admin-tile"
                >
                  <LifeBuoy className="h-5 w-5 text-ink-800" />
                  <p className="m-0 mt-3 hm-money text-2xl font-extrabold text-ink-900">
                    {openIssueCount}
                  </p>
                  <p className="m-0 mt-0.5 text-xs font-semibold text-ink-500">
                    Open support issues
                  </p>
                </Link>
              </div>

              {/* Role Workspace Shortcuts */}
              {((profile?.role === 'partner' && profile.account_status !== 'suspended') || partnerMembershipActive) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white p-5">
                  <div className="flex items-center gap-3">
                    <Building2 className="h-6 w-6 text-brass-600" />
                    <p className="m-0 text-sm font-bold text-ink-900">
                      Partner Account
                    </p>
                  </div>
                  <Link href="/partners" className="hm-btn hm-btn-primary">
                    Partner Workspace
                  </Link>
                </div>
              )}

              {profile?.role === 'admin' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white p-5">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="h-6 w-6 text-brass-600" />
                    <p className="m-0 text-sm font-bold text-ink-900">
                      Administrator Account
                    </p>
                  </div>
                  <Link href="/admin" className="hm-btn hm-btn-primary">
                    Admin Console
                  </Link>
                </div>
              )}

              {(!profile || profile.role === 'guest') && !partnerMembershipActive && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-5">
                  <p className="m-0 text-sm font-bold text-ink-900">
                    Own, manage, or refer shortlets in Lagos?
                  </p>
                  <Link href="/partners/apply" className="hm-btn hm-btn-ghost">
                    Become a partner
                  </Link>
                </div>
              )}
            </div>

            {/* Compact Contact Profile Card */}
            <section className="hm-card p-6 lg:col-span-5">
              <h2 className="serif m-0 mb-5 text-2xl font-medium text-ink-900">
                Contact details
              </h2>

              <form onSubmit={saveProfile} className="space-y-4">
                <FormField label="Account email">
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      disabled
                      value={email}
                      className={`hm-input bg-paper text-ink-500`}
                    />
                  )}
                </FormField>

                <FormField label="Full name">
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      required
                      minLength={2}
                      maxLength={120}
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      className="hm-input"
                    />
                  )}
                </FormField>

                <FormField label="Phone number" optional>
                  {fieldProps => (
                    <input
                      {...fieldProps}
                      type="tel"
                      inputMode="tel"
                      maxLength={32}
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="+234…"
                      className="hm-input"
                    />
                  )}
                </FormField>

                {(profile?.role === 'partner' || partnerMembershipActive) && (
                  <FormField label="Business / trading name" optional>
                    {fieldProps => (
                      <input
                        {...fieldProps}
                        maxLength={160}
                        value={company}
                        onChange={e => setCompany(e.target.value)}
                        className="hm-input"
                      />
                    )}
                  </FormField>
                )}

                {error && (
                  <p role="alert" className="m-0 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                )}
                {notice && (
                  <p role="status" className="m-0 text-xs font-semibold text-emerald-700">
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="hm-btn hm-btn-primary min-h-[48px] w-full"
                >
                  {saving ? 'Saving changes…' : 'Save profile details'}
                </button>
              </form>
            </section>
          </div>
        )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
