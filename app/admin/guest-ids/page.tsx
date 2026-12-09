'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { AdminNav } from '../admin-nav';

type IdRow = {
  id: string;
  user_id: string;
  id_type: string;
  front_path: string;
  back_path: string | null;
  status: 'submitted' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
  full_name_on_id: string | null;
  date_of_birth: string | null;
  guestName?: string;
};

const ID_LABELS: Record<string, string> = {
  passport: 'International passport',
  drivers_licence: "Driver's licence",
  nin_card: 'NIN card',
  voters_card: "Voter's card",
};

export default function AdminGuestIdsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<IdRow[]>([]);
  const [filter, setFilter] = useState<'submitted' | 'approved' | 'rejected'>('submitted');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!db) {
      setError('Admin console is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/guest-ids');
      return;
    }
    const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);
    const { data, error: loadError } = await db
      .from('guest_identity_documents')
      .select('id,user_id,id_type,front_path,back_path,status,review_note,created_at,full_name_on_id,date_of_birth')
      .order('created_at', { ascending: false })
      .limit(200);
    if (loadError) {
      setError(loadError.message);
    } else {
      const list = (data ?? []) as IdRow[];
      const ids = [...new Set(list.map(r => r.user_id))];
      const { data: profiles } = ids.length
        ? await db.from('profiles').select('id,full_name').in('id', ids)
        : { data: [] };
      const names = new Map(
        ((profiles ?? []) as Array<{ id: string; full_name?: string | null }>).map(p => [
          p.id,
          p.full_name || p.id.slice(0, 8),
        ]),
      );
      setRows(list.map(r => ({ ...r, guestName: names.get(r.user_id) })));
      setError('');
    }
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function openFile(path: string) {
    if (!db) return;
    const { data, error: signError } = await db.storage.from('guest-ids').createSignedUrl(path, 120);
    if (signError || !data?.signedUrl) {
      setError(signError?.message || 'Could not open that file.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function review(row: IdRow, next: 'approved' | 'rejected') {
    if (!db) return;
    const note = (notes[row.id] ?? '').trim();
    if (next === 'rejected' && !note) {
      setError('Tell the guest what to fix before rejecting.');
      return;
    }
    setError('');
    setNotice('');
    setBusyId(row.id);
    const { error: rpcError } = await db.rpc('review_guest_identity', {
      target_document_id: row.id,
      next_status: next,
      note: note || null,
    });
    setBusyId('');
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice(next === 'approved' ? 'ID approved.' : 'ID rejected. The guest will be asked to upload again.');
    await load();
  }

  const visible = rows.filter(r => r.status === filter);

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="serif text-3xl font-medium text-ink-900 sm:text-5xl">Guest IDs</h1>
          {allowed && <AdminNav current="guest-ids" />}
        </div>

        {error && <p className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">{error}</p>}
        {notice && <p className="mt-5 rounded-2xl bg-paper p-4 text-xs font-semibold text-ink-900">{notice}</p>}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading IDs…</p>
        ) : !allowed ? (
          <p className="mt-8 text-sm text-red-800">Administrator access required.</p>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="m-0 max-w-2xl text-sm text-ink-700">
              Guests can pay as soon as they upload an ID. Review it afterwards and reject it, with a reason, if it is unreadable or does not match the guest.
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
              {(['submitted', 'approved', 'rejected'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={filter === s}
                  onClick={() => setFilter(s)}
                  className={`hm-btn min-h-[40px] ${filter === s ? 'hm-btn-primary' : 'hm-btn-ghost'}`}
                >
                  {s === 'submitted' ? 'To review' : s === 'approved' ? 'Approved' : 'Rejected'} ({rows.filter(r => r.status === s).length})
                </button>
              ))}
            </div>

            {visible.length === 0 ? (
              <p className="text-sm text-ink-600">Nothing here.</p>
            ) : (
              <div className="divide-y divide-ink-100">
                {visible.map(row => (
                  <article key={row.id} className="space-y-3 py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <strong className="text-ink-900">{row.guestName || row.user_id.slice(0, 8)}</strong>
                      <span className="text-xs text-ink-500">
                        {ID_LABELS[row.id_type] ?? row.id_type} · {new Date(row.created_at).toLocaleString('en-NG')}
                      </span>
                    </div>
                    <p className="m-0 text-sm text-ink-700">
                      On ID: <strong>{row.full_name_on_id || 'not given'}</strong>, born {row.date_of_birth || 'not given'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="hm-btn hm-btn-ghost min-h-[40px]" onClick={() => void openFile(row.front_path)}>
                        View front
                      </button>
                      {row.back_path && (
                        <button type="button" className="hm-btn hm-btn-ghost min-h-[40px]" onClick={() => void openFile(row.back_path as string)}>
                          View back
                        </button>
                      )}
                    </div>
                    {row.review_note && <p className="m-0 text-xs text-ink-600">Note: {row.review_note}</p>}
                    {row.status === 'submitted' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={notes[row.id] ?? ''}
                          onChange={e => setNotes(prev => ({ ...prev, [row.id]: e.target.value }))}
                          placeholder="Reason, if rejecting"
                          aria-label={`Rejection reason for ${row.guestName || 'guest'}`}
                          className="hm-input max-w-sm"
                        />
                        <button type="button" disabled={busyId === row.id} className="hm-btn hm-btn-primary min-h-[40px]" onClick={() => void review(row, 'approved')}>
                          Approve
                        </button>
                        <button type="button" disabled={busyId === row.id} className="hm-btn hm-btn-ghost min-h-[40px]" onClick={() => void review(row, 'rejected')}>
                          Reject
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
