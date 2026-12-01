'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase, isMissingSchemaObjectError } from '@/lib/next-supabase';
import { SiteFooter, SiteHeader } from '@/components/site/SiteShell';
import { PartnerNav } from '../partner-nav';

type PropertyOption = { id: string; title: string; area: string | null; status: string };
type PartnerOption = { id: string; full_name: string | null; role: string | null };
type DealOffer = {
  id: string;
  property_id: string;
  created_by: string;
  target_agent_id: string | null;
  commission_type: 'percentage' | 'fixed';
  commission_rate_bps: number | null;
  fixed_amount_ngn: number | null;
  status: 'open' | 'accepted' | 'withdrawn' | 'expired';
  terms_note: string;
  expires_at: string | null;
  accepted_by: string | null;
  accepted_at: string | null;
  created_at: string;
};

const naira = (value: number) => '₦' + Math.round(value || 0).toLocaleString('en-NG');

export default function PartnerDealsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [userId, setUserId] = useState('');
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [offers, setOffers] = useState<DealOffer[]>([]);
  const [propertyId, setPropertyId] = useState('');
  const [commissionType, setCommissionType] = useState<'percentage' | 'fixed'>('percentage');
  const [percentage, setPercentage] = useState('30');
  const [fixedAmount, setFixedAmount] = useState('');
  const [targetAgentId, setTargetAgentId] = useState('');
  const [targetPartnerSearch, setTargetPartnerSearch] = useState('');
  const [partners, setPartners] = useState<PartnerOption[]>([]);
  const [termsNote, setTermsNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('HAMLET is not connected to the database on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/partners/deals');
      return;
    }
    setUserId(user.id);
    const [profileResult, membershipResult, propertyResult, offerResult, partnerProfilesResult, activeMembershipsResult] = await Promise.all([
      db.from('profiles').select('role,account_status').eq('id', user.id).maybeSingle(),
      db.from('partner_network_memberships').select('status').eq('user_id', user.id).maybeSingle(),
      db.from('properties').select('id,title,area,status').order('updated_at', { ascending: false }),
      db.from('owner_agent_deal_offers').select('*').order('created_at', { ascending: false }),
      db.from('profiles').select('id,full_name,role').eq('account_status', 'active').order('full_name'),
      db.from('partner_network_memberships').select('user_id').eq('status', 'active'),
    ]);
    const active = profileResult.data?.account_status === 'active';
    const isPartner = profileResult.data?.role === 'partner' || membershipResult.data?.status === 'active';
    if (!active || !isPartner) {
      setError('An active HAMLET partner account is required to use owner-agent deals.');
      setLoading(false);
      return;
    }
    if (propertyResult.error) {
      setError('We could not load properties you are authorised to manage.');
    } else {
      const rows = (propertyResult.data || []) as PropertyOption[];
      setProperties(rows);
      if (rows.length) setPropertyId(current => current || rows[0].id);
    }
    if (!partnerProfilesResult.error && !activeMembershipsResult.error) {
      const memberIds = new Set((activeMembershipsResult.data || []).map(row => row.user_id));
      const eligible = (partnerProfilesResult.data || []).filter(row => row.id !== user.id && (row.role === 'partner' || memberIds.has(row.id)));
      setPartners(eligible as PartnerOption[]);
    }
    if (offerResult.error) {
      setError(isMissingSchemaObjectError(offerResult.error)
        ? 'The owner-agent deal module is waiting for its database migration to be approved and deployed.'
        : 'We could not load deal offers. Refresh and try again.');
    } else {
      setOffers((offerResult.data || []) as DealOffer[]);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? load() : undefined);
    return () => { active = false; };
  }, [load]);

  async function createOffer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !propertyId) return;
    const rateBps = Math.round(Number(percentage) * 100);
    const fixedNgn = Math.round(Number(fixedAmount));
    if (commissionType === 'percentage' && (!Number.isFinite(rateBps) || rateBps < 1 || rateBps > 10000)) {
      setError('Enter a commission percentage between 0.01% and 100%.');
      return;
    }
    if (commissionType === 'fixed' && (!Number.isFinite(fixedNgn) || fixedNgn < 1)) {
      setError('Enter a valid fixed amount in Naira.');
      return;
    }
    setSaving(true); setError(''); setNotice('');
    const payload = {
      property_id: propertyId,
      created_by: userId,
      target_agent_id: targetAgentId || null,
      commission_type: commissionType,
      commission_rate_bps: commissionType === 'percentage' ? rateBps : null,
      fixed_amount_ngn: commissionType === 'fixed' ? fixedNgn : null,
      terms_note: termsNote.trim(),
      status: 'open',
    };
    const { error: insertError } = await db.from('owner_agent_deal_offers').insert(payload);
    if (insertError) setError(insertError.message);
    else {
      setNotice('Deal offer published. Eligible partners can now review and accept it.');
      setTermsNote(''); setTargetAgentId(''); setTargetPartnerSearch('');
      await load();
    }
    setSaving(false);
  }

  async function acceptOffer(offerId: string) {
    if (!db) return;
    setSaving(true); setError(''); setNotice('');
    const { error: rpcError } = await db.rpc('accept_owner_agent_deal_offer', { target_offer_id: offerId });
    if (rpcError) setError(rpcError.message);
    else { setNotice('Deal accepted. The terms are now eligible to be snapshotted on a matching booking request.'); await load(); }
    setSaving(false);
  }

  async function withdrawOffer(offerId: string) {
    if (!db) return;
    setSaving(true); setError(''); setNotice('');
    const { error: updateError } = await db.from('owner_agent_deal_offers')
      .update({ status: 'withdrawn', withdrawn_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', offerId).eq('status', 'open');
    if (updateError) setError(updateError.message);
    else { setNotice('Offer withdrawn.'); await load(); }
    setSaving(false);
  }

  const propertyNames = new Map(properties.map(p => [p.id, p.title]));
  const visibleOffers = offers.filter(o => o.status === 'open' || o.status === 'accepted');

  return (
    <div className="hm-page flex min-h-screen flex-col">
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <p className="eyebrow">The Partners Network</p>
        <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">Owner-agent deals</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-ink-600">
          Owners and authorised managers can publish transparent earning offers. Partners can review the terms and accept them before bringing a guest.
          An accepted offer is snapshotted when the partner submits an eligible booking. The owner-funded commission is then tracked separately from the guest-fee referral allocation and is payable through HAMLET's approval process after the stay.
        </p>
        <div className="mt-6"><PartnerNav current="deals" hideNewListingAction /></div>
        {error && <p role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
        {loading ? <p className="mt-8 text-sm text-ink-600">Loading deal board…</p> : (
          <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <section className="rounded-3xl border border-ink-100 bg-white p-5 sm:p-6">
              <h2 className="serif text-2xl text-ink-900">Publish an owner deal</h2>
              <p className="mt-2 text-xs leading-6 text-ink-600">Only create an offer you are authorised to make for this property. The offer is visible to the HAMLET partner network unless you target one partner.</p>
              <form onSubmit={createOffer} className="mt-5 space-y-4">
                <label className="block text-xs font-bold text-ink-700">Property
                  <select value={propertyId} onChange={e => setPropertyId(e.target.value)} required className="mt-1 min-h-12 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm">
                    <option value="">Choose a property</option>
                    {properties.map(p => <option key={p.id} value={p.id}>{p.title} · {p.area}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-bold text-ink-700">Commission type
                    <select value={commissionType} onChange={e => setCommissionType(e.target.value as 'percentage' | 'fixed')} className="mt-1 min-h-12 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm">
                      <option value="percentage">Percentage</option><option value="fixed">Fixed per stay</option>
                    </select>
                  </label>
                  {commissionType === 'percentage' ? (
                    <label className="block text-xs font-bold text-ink-700">Agent share (%)
                      <input type="number" min="0.01" max="100" step="0.01" value={percentage} onChange={e => setPercentage(e.target.value)} required className="mt-1 min-h-12 w-full rounded-xl border border-ink-200 px-3 text-sm" />
                    </label>
                  ) : (
                    <label className="block text-xs font-bold text-ink-700">Fixed amount (₦)
                      <input type="number" min="1" step="1" value={fixedAmount} onChange={e => setFixedAmount(e.target.value)} required className="mt-1 min-h-12 w-full rounded-xl border border-ink-200 px-3 text-sm" />
                    </label>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-ink-700" htmlFor="target-partner-search">Target partner (optional)</label>
                  <input id="target-partner-search" type="search" value={targetPartnerSearch} onChange={e => setTargetPartnerSearch(e.target.value)} placeholder="Search active HAMLET partners by name" className="min-h-12 w-full rounded-xl border border-ink-200 px-3 text-sm" />
                  <select aria-label="Choose target partner" value={targetAgentId} onChange={e => setTargetAgentId(e.target.value)} className="min-h-12 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm">
                    <option value="">All eligible partners</option>
                    {partners.filter(partner => (partner.full_name || 'HAMLET partner').toLowerCase().includes(targetPartnerSearch.trim().toLowerCase())).map(partner => <option key={partner.id} value={partner.id}>{partner.full_name || 'HAMLET partner'}</option>)}
                  </select>
                  <p className="text-[11px] text-ink-500">Leave as “All eligible partners” to publish to the network. Only active partner accounts are selectable.</p>
                </div>
                <label className="block text-xs font-bold text-ink-700">Deal notes / conditions
                  <textarea value={termsNote} onChange={e => setTermsNote(e.target.value)} maxLength={1000} rows={3} placeholder="Explain the scope, conditions and what the agent is expected to do." className="mt-1 w-full rounded-xl border border-ink-200 p-3 text-sm" />
                </label>
                <button type="submit" disabled={saving || !properties.length} className="hm-btn hm-btn-lime min-h-12 w-full disabled:opacity-50">{saving ? 'Saving…' : 'Publish deal offer'}</button>
              </form>
            </section>
            <section>
              <div className="flex items-end justify-between gap-3">
                <div><h2 className="serif text-2xl text-ink-900">Deal board</h2><p className="mt-1 text-xs text-ink-500">Open offers and accepted agreements</p></div>
                <button type="button" onClick={() => void load()} className="secondary-button">Refresh</button>
              </div>
              <div className="mt-4 space-y-3">
                {visibleOffers.length ? visibleOffers.map(offer => {
                  const isOwner = offer.created_by === userId;
                  const isTargeted = !offer.target_agent_id || offer.target_agent_id === userId;
                  const amount = offer.commission_type === 'percentage'
                    ? `${(Number(offer.commission_rate_bps || 0) / 100).toFixed(2)}% of accommodation`
                    : `${naira(Number(offer.fixed_amount_ngn || 0))} per stay`;
                  return <article key={offer.id} className="rounded-2xl border border-ink-100 bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><p className="text-[11px] font-bold uppercase tracking-wide text-brass-700">{offer.status === 'accepted' ? 'Accepted' : 'Open offer'}</p>
                        <h3 className="serif mt-1 text-xl text-ink-900">{propertyNames.get(offer.property_id) || 'HAMLET property'}</h3></div>
                      <p className="font-mono text-lg font-bold text-ink-900">{amount}</p>
                    </div>
                    {offer.terms_note && <p className="mt-3 text-sm leading-6 text-ink-600">{offer.terms_note}</p>}
                    <p className="mt-3 text-[11px] text-ink-500">{offer.target_agent_id ? 'Targeted partner offer' : 'Open to eligible partners'} · {new Date(offer.created_at).toLocaleDateString('en-NG')}</p>
                    {offer.status === 'open' && <div className="mt-4 flex flex-wrap gap-2">
                      {!isOwner && isTargeted && <button type="button" disabled={saving} onClick={() => void acceptOffer(offer.id)} className="hm-btn hm-btn-lime">Accept deal</button>}
                      {isOwner && <button type="button" disabled={saving} onClick={() => void withdrawOffer(offer.id)} className="secondary-button">Withdraw offer</button>}
                    </div>}
                    {offer.status === 'accepted' && <p className="mt-3 text-xs font-semibold text-emerald-800">Accepted by a HAMLET partner. This offer can be applied to eligible future booking requests under its saved terms.</p>}
                  </article>;
                }) : <div className="rounded-2xl border border-dashed border-ink-200 p-8 text-center text-sm text-ink-500">No open deal offers yet. Publish the first owner-agent deal.</div>}
              </div>
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
