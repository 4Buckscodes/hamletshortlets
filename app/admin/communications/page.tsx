'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { AdminNav } from '../admin-nav';
import { RayPropPartnerAssignment } from '@/components/admin/RayPropPartnerAssignment';

type AdminNotification = {
  id: string;
  event_type: string;
  title: string;
  message: string;
  target_type: string | null;
  target_id: string | null;
  recipient_email: string | null;
  delivery_status: 'pending' | 'processing' | 'sent' | 'failed';
  delivery_attempts: number;
  delivered_at: string | null;
  last_delivery_error: string | null;
  read_at: string | null;
  created_at: string;
};

const DELIVERY_LABELS: Record<AdminNotification['delivery_status'], string> = {
  pending: 'Email queued',
  processing: 'Email sending',
  sent: 'Email accepted',
  failed: 'Email needs retry',
};

const RAYPROP_MESSAGE = `Hello Ezekiel,

We are reaching out on behalf of HAMLET (https://hamlet.rest), a Nigerian shortlet accommodation marketplace.

We are interested in integrating RayProp's API to access shortlet property listings, pricing and availability on our platform.

We would like to formally request access to your Sandbox API for testing and integration.

Kindly share the following:
- Sandbox API access and credentials.
- API integration documentation.
- Partnership requirements and applicable commercial terms.
- Guidelines for displaying RayProp listings on HAMLET.

We look forward to exploring a potential partnership.

Best regards,
HAMLET Team
https://hamlet.rest`;

export default function AdminCommunicationsPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [rows, setRows] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendNotice, setSendNotice] = useState('');
  const [sendError, setSendError] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('Communications inbox is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/communications');
      return;
    }
    const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (profile?.role !== 'admin') {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);
    const { data, error: queryError } = await db
      .from('admin_notifications')
      .select('id,event_type,title,message,target_type,target_id,recipient_email,delivery_status,delivery_attempts,delivered_at,last_delivery_error,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (queryError) setError('Could not load notifications. Apply the communications-centre migrations and try again.');
    else setRows((data || []) as AdminNotification[]);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function markRead(id: string) {
    if (!db) return;
    const readAt = new Date().toISOString();
    const { error: updateError } = await db
      .from('admin_notifications')
      .update({ read_at: readAt })
      .eq('id', id);
    if (updateError) setError('Could not update notification status.');
    else setRows(current => current.map(row => row.id === id ? { ...row, read_at: readAt } : row));
  }

  async function sendEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || sending) return;
    if (!window.confirm(`Send this email to ${to.trim()} from HAMLET?`)) return;
    setSending(true);
    setSendError('');
    setSendNotice('');
    try {
      const { data, error: invokeError } = await db.functions.invoke('admin-send-email', {
        body: { to: to.trim(), subject: subject.trim(), text: message.trim() },
      });
      if (invokeError) throw new Error(invokeError.message || 'The email request failed.');
      if (!data?.ok || !data?.id) throw new Error(data?.error || 'Resend did not confirm acceptance.');
      setSendNotice(`Resend accepted the email${data.from ? ` from ${data.from}` : ''}. Message ID: ${data.id}. Check Resend → Emails for delivery status.`);
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : 'Could not send the email.');
    } finally {
      setSending(false);
    }
  }

  const unread = rows.filter(row => !row.read_at).length;

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">HAMLET operations</p>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">Communications</h1>
            <p className="mt-2 text-sm text-ink-600">{unread} unread · Latest 200 operational events</p>
          </div>
          {allowed && <AdminNav current="communications" />}
        </div>
        {error && <p role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800">{error}</p>}
        {loading ? <p className="mt-8 text-sm text-ink-600">Loading communications…</p> : !allowed ? (
          <p className="mt-8 text-sm text-red-800">Administrator access required.</p>
        ) : (
          <>
            <RayPropPartnerAssignment />
            <section className="mt-7 rounded-3xl border border-ink-100 bg-white p-5 shadow-sm sm:p-7">
              <p className="eyebrow">Direct email</p>
              <h2 className="serif mt-1 text-2xl font-medium text-ink-900">Send an email as HAMLET</h2>
              <p className="mt-2 text-sm text-ink-600">Uses HAMLET's existing Resend configuration. The sender address and credentials stay on the server.</p>
              <form onSubmit={sendEmail} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="email-from" className="mb-1 block text-xs font-semibold text-ink-600">From</label>
                  <input id="email-from" value="HAMLET outreach sender (set on the server)" readOnly className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-3 text-sm text-ink-600" />
                </div>
                <div>
                  <label htmlFor="email-to" className="mb-1 block text-xs font-semibold text-ink-600">Recipient</label>
                  <input id="email-to" type="email" required maxLength={254} value={to} onChange={event => setTo(event.target.value)} className="w-full rounded-xl border border-ink-200 px-3 py-3 text-sm text-ink-900" />
                </div>
                <div>
                  <label htmlFor="email-subject" className="mb-1 block text-xs font-semibold text-ink-600">Subject</label>
                  <input id="email-subject" required maxLength={180} value={subject} onChange={event => setSubject(event.target.value)} className="w-full rounded-xl border border-ink-200 px-3 py-3 text-sm text-ink-900" />
                </div>
                <div>
                  <label htmlFor="email-message" className="mb-1 block text-xs font-semibold text-ink-600">Message</label>
                  <textarea id="email-message" required minLength={10} maxLength={10000} rows={12} value={message} onChange={event => setMessage(event.target.value)} className="w-full rounded-xl border border-ink-200 px-3 py-3 text-sm leading-6 text-ink-900" />
                  <p className="mt-1 text-right text-xs text-ink-500">{message.length}/10,000 characters</p>
                </div>
                {sendError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sendError}</p>}
                {sendNotice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{sendNotice}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={sending || !to.trim() || !subject.trim() || message.trim().length < 10} className="primary-button min-h-[44px] disabled:cursor-not-allowed disabled:opacity-50">
                    {sending ? 'Sending…' : 'Send email'}
                  </button>
                  <button type="button" onClick={() => { setTo('ezekiel@rayprop.io'); setSubject('Request for RayProp API Access – HAMLET'); setMessage(RAYPROP_MESSAGE); setSendError(''); setSendNotice(''); }} className="secondary-button min-h-[44px]">Load RayProp draft</button>
                </div>
                <p className="text-xs text-ink-500">One recipient per send. Sending requires administrator access and is recorded in the admin audit log and in Resend's email logs. Resend acceptance is not a guarantee of inbox delivery.</p>
              </form>
            </section>

            <section className="mt-8">
              <h2 className="serif text-2xl font-medium text-ink-900">Operational notifications</h2>
              {rows.length ? (
                <div className="mt-5 space-y-3">
                  {rows.map(row => (
                    <article key={row.id} className={`rounded-2xl border bg-white p-5 ${row.read_at ? 'border-ink-100' : 'border-brass-400'}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="m-0 text-sm font-bold text-ink-900">{row.title}</h3>
                            {!row.read_at && <span className="rounded-full bg-brass-100 px-2 py-1 text-[11px] font-bold text-brass-800">NEW</span>}
                            <span className="rounded-full bg-ink-50 px-2 py-1 text-[11px] font-semibold text-ink-600">{DELIVERY_LABELS[row.delivery_status]}</span>
                          </div>
                          <p className="mt-2 text-sm text-ink-700">{row.message}</p>
                          <p className="mt-2 text-xs text-ink-500">{row.event_type} · {new Date(row.created_at).toLocaleString('en-NG')} · Attempts: {row.delivery_attempts}{row.delivered_at ? ` · Accepted: ${new Date(row.delivered_at).toLocaleString('en-NG')}` : ''}</p>
                          {row.last_delivery_error && <p className="mt-2 text-xs text-red-700">Last delivery error: {row.last_delivery_error}</p>}
                          {row.target_type === 'partner_application' && row.target_id && <Link className="mt-3 inline-block text-xs font-bold text-brass-800 underline" href="/admin/partners">Open partner queue</Link>}
                        </div>
                        {!row.read_at && <button type="button" onClick={() => void markRead(row.id)} className="secondary-button min-h-[38px] text-xs">Mark read</button>}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="mt-5 rounded-3xl border border-dashed border-ink-300 bg-white p-10 text-center text-sm text-ink-500">No operational notifications yet.</div>
              )}
            </section>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
