'use client';

import { useCallback, useEffect, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { Button } from '@/components/ui';

type PartnerOption = { user_id: string; full_name: string; company: string; is_assigned: boolean };

export function RayPropPartnerAssignment() {
  const [options, setOptions] = useState<PartnerOption[]>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const db = getBrowserSupabase();
    if (!db) { setError('Admin workspace is not configured.'); setLoading(false); return; }
    const { data, error: rpcError } = await db.rpc('admin_list_rayprop_partner_accounts');
    if (rpcError) setError(rpcError.message);
    else {
      const rows = (data || []) as PartnerOption[];
      setOptions(rows);
      setSelected(rows.find(row => row.is_assigned)?.user_id || rows[0]?.user_id || '');
      setError('');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save() {
    const db = getBrowserSupabase();
    if (!db || !selected || saving) return;
    const partner = options.find(option => option.user_id === selected);
    if (!partner || !window.confirm('Assign RayProp booking requests to ' + partner.full_name + ' (' + partner.company + ')?')) return;
    setSaving(true); setError(''); setNotice('');
    const { error: rpcError } = await db.rpc('admin_assign_provider_partner', {
      target_provider: 'rayprop',
      target_partner_user_id: selected,
      assignment_active: true,
    });
    if (rpcError) setError(rpcError.message);
    else { setNotice('RayProp is now assigned to ' + partner.full_name + '. Existing and new RayProp requests will appear in that account’s Partner Workspace.'); await load(); }
    setSaving(false);
  }

  return (
    <section className="mt-7 rounded-3xl border border-ink-100 bg-white p-5 shadow-sm sm:p-7">
      <p className="eyebrow">Provider routing</p>
      <h2 className="serif mt-1 text-2xl font-medium text-ink-900">RayProp Partner Workspace account</h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-600">
        Assign the dedicated RayProp Partner Network account here. This account receives the provider booking queue and can report availability. It cannot confirm guest reservations or access guest contact details.
      </p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
      {loading ? <p className="mt-4 text-sm text-ink-600">Loading active partner accounts…</p> : options.length === 0 ? (
        <p className="mt-4 text-sm text-ink-600">No active Partner Network accounts found. Create and activate the dedicated RayProp account first.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="rayprop-partner-account" className="mb-1 block text-xs font-semibold text-ink-700">Dedicated RayProp account</label>
            <select id="rayprop-partner-account" value={selected} onChange={event => setSelected(event.target.value)} className="w-full rounded-xl border border-ink-200 bg-white px-3 py-3 text-sm text-ink-900">
              {options.map(option => <option key={option.user_id} value={option.user_id}>{option.full_name} · {option.company}{option.is_assigned ? ' (currently assigned)' : ''}</option>)}
            </select>
          </div>
          <Button onClick={() => void save()} disabled={!selected || saving}>{saving ? 'Saving…' : 'Assign RayProp account'}</Button>
        </div>
      )}
    </section>
  );
}
