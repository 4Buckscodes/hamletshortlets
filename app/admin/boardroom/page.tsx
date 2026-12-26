'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getBrowserSupabase } from '@/lib/next-supabase';
import { SiteHeader, SiteFooter } from '@/components/site/SiteShell';
import { FocusedDrawer, FormField, FIELD_INPUT_CLASS } from '@/components/forms/ProgressiveFormPrimitives';
import { MUSES, buildMuseBrief, removePersonalDetails, unfinishedParts, whatsAppReplyUrl, type MuseId } from '@/lib/boardroom';
import '@/components/admin/admin-desk.css';

type Status = 'new' | 'drafting' | 'answered' | 'closed';
type TeamMessage = {
  id: string;
  reference: string;
  sender_name: string;
  reply_kind: 'email' | 'phone' | 'erased';
  reply_contact: string;
  message: string;
  urgent: boolean;
  status: Status;
  assigned_muse: MuseId;
  draft_reply: string;
  team_note: string;
  created_at: string;
};

const TABS: ReadonlyArray<{ id: string; label: string; has: readonly Status[]; empty: string }> = [
  { id: 'waiting', label: 'Waiting', has: ['new', 'drafting'], empty: 'Nobody is waiting. New messages from Horatio appear here.' },
  { id: 'answered', label: 'Answered', has: ['answered'], empty: 'No answered messages yet.' },
  { id: 'closed', label: 'Closed', has: ['closed'], empty: 'No closed messages.' },
];
const STATUS_LABEL: Record<Status, string> = { new: 'New', drafting: 'Being worked on', answered: 'Answered', closed: 'Closed' };
const museLabel = (id: MuseId) => MUSES.find(m => m.id === id)?.label ?? 'Guest Care';
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });

export default function AdminBoardroomPage() {
  const db = useMemo(() => getBrowserSupabase(), []);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<TeamMessage[]>([]);
  const [tab, setTab] = useState('waiting');
  const [selected, setSelected] = useState<TeamMessage | null>(null);
  const [muse, setMuse] = useState<MuseId>('guest_care');
  const [clean, setClean] = useState('');
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!db) {
      setError('The Boardroom is not configured on this deployment.');
      setLoading(false);
      return;
    }
    const { data: session } = await db.auth.getSession();
    const user = session.session?.user;
    if (!user) {
      window.location.assign('/signin?next=/admin/boardroom');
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
      .from('team_messages')
      .select('id,reference,sender_name,reply_kind,reply_contact,message,urgent,status,assigned_muse,draft_reply,team_note,created_at')
      .order('created_at', { ascending: false })
      .limit(300);
    if (queryError) setError('Could not load messages. Refresh to try again.');
    else setRows((data || []) as TeamMessage[]);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function open(row: TeamMessage) {
    setSelected(row);
    setMuse(row.assigned_muse);
    setClean(removePersonalDetails(row.message, row.sender_name));
    setDraft(row.draft_reply);
    setNote(row.team_note);
    setCopied(false);
    setError('');
    setNotice('');
  }

  const changed = Boolean(selected && (draft !== selected.draft_reply || note !== selected.team_note));
  function close() {
    if (busy || (changed && !window.confirm('Close without saving your draft?'))) return;
    setSelected(null);
    setError('');
  }

  async function save(status: Status): Promise<string | null> {
    if (!db || !selected) return 'The Boardroom is not available.';
    const { error: rpcError } = await db.rpc('admin_update_team_message', {
      target_message_id: selected.id,
      next_status: status,
      next_muse: muse,
      next_draft: draft.trim(),
      next_note: note.trim(),
    });
    return rpcError ? rpcError.message : null;
  }

  async function saveAndClose(status: Status, done: string) {
    setBusy(true);
    setError('');
    const failure = await save(status);
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setNotice(done);
    setSelected(null);
    await load();
  }

  async function copyBrief() {
    if (!selected) return;
    setError('');
    try {
      await navigator.clipboard.writeText(buildMuseBrief({ muse, cleanMessage: clean, urgent: selected.urgent }));
      setCopied(true);
    } catch {
      setError('Your browser blocked copying. Select the cleaned text and copy it by hand.');
    }
  }

  const unfinished = unfinishedParts(draft);
  const canReply = draft.trim().length > 0 && unfinished.length === 0;

  async function sendEmail() {
    if (!db || !selected || !canReply || busy) return;
    if (!window.confirm(`Send this reply to ${selected.reply_contact} from HAMLET?`)) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: invokeError } = await db.functions.invoke('admin-send-email', {
        body: { to: selected.reply_contact, subject: `Your message to HAMLET (${selected.reference})`, text: draft.trim() },
      });
      if (invokeError || !data?.ok) {
        setError(`The reply was not confirmed as sent. Check Resend before trying again. ${data?.error ?? invokeError?.message ?? ''}`.trim());
        return;
      }
      const failure = await save('answered');
      if (failure) {
        setError('The email WAS sent, but the message could not be marked as answered. Do not send it again; use “Mark as answered”.');
        return;
      }
      setNotice(`Reply sent to ${selected.sender_name}.`);
      setSelected(null);
      await load();
    } catch {
      setError('The connection dropped. The email may have been sent: check Resend before trying again.');
    } finally {
      setBusy(false);
    }
  }

  async function erase() {
    if (!db || !selected || busy) return;
    if (!window.confirm('Permanently erase this person’s name, contact and message? This cannot be undone.')) return;
    setBusy(true);
    setError('');
    const { error: rpcError } = await db.rpc('admin_erase_team_message', { target_message_id: selected.id });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice('Personal details erased.');
    setSelected(null);
    await load();
  }

  const active = TABS.find(t => t.id === tab) ?? TABS[0];
  const shown = rows.filter(r => active.has.includes(r.status));
  // Waiting: urgent first, then whoever has waited longest.
  if (active.id === 'waiting') {
    shown.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.created_at.localeCompare(b.created_at));
  }

  return (
    <div className="hm-page" style={{ display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <main className="hm-main hm-workspace">
        <header className="ad-head">
          <div>
            <h1 className="serif mt-2 text-3xl font-medium text-ink-900 sm:text-5xl">Boardroom</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-600">
              Messages customers sent through Horatio. Copy the cleaned version to a Muse, paste its draft back here, check it, then send it.
            </p>
          </div>
        </header>

        {error && !selected && <p className="ad-note ad-note-bad" role="alert">{error}</p>}
        {notice && <p className="ad-note ad-note-ok" role="status">{notice}</p>}

        {loading ? (
          <p className="mt-8 text-sm text-ink-600">Loading messages…</p>
        ) : !allowed ? (
          <p className="ad-note ad-note-bad">Administrator access required.</p>
        ) : (
          <>
            <div className="ad-tabs mt-6" role="group" aria-label="Show messages">
              {TABS.map(t => (
                <button key={t.id} type="button" aria-pressed={t.id === tab} className={`ad-tab${t.id === tab ? ' is-active' : ''}`} onClick={() => setTab(t.id)}>
                  {t.label} <span>{rows.filter(r => t.has.includes(r.status)).length}</span>
                </button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="ad-empty">{active.empty}</p>
            ) : (
              <ul className="ad-messages">
                {shown.map(row => (
                  <li key={row.id} className="ad-row">
                    <div>
                      <p className="ad-ref">{row.urgent && <b>Urgent · </b>}{row.reference}</p>
                      <strong>{row.sender_name}</strong>
                      <p className="ad-message-text">{row.message}</p>
                      <p>{when(row.created_at)} · {STATUS_LABEL[row.status]} · {museLabel(row.assigned_muse)}</p>
                    </div>
                    <button type="button" className="ad-btn" aria-label={`Open message ${row.reference}`} onClick={() => open(row)}>Open</button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        <FocusedDrawer
          error={error}
          open={Boolean(selected)}
          title={selected ? `Message from ${selected.sender_name}` : 'Message'}
          subtitle={selected ? `${selected.reference} · ${when(selected.created_at)}` : undefined}
          onClose={close}
        >
          {selected && (
            <div className="space-y-6">
              <section>
                {selected.urgent && <p className="ad-note ad-note-bad">Urgent: this affects a stay happening now. Phone or WhatsApp the customer first.</p>}
                <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-sm leading-relaxed text-ink-800">{selected.message}</p>
                {selected.reply_contact && <p className="mt-2 text-sm text-ink-600">Reply to: {selected.reply_contact}</p>}
              </section>

              {selected.reply_kind !== 'erased' && (
                <>
                  <section className="space-y-4">
                    <h3 className="serif text-xl font-medium text-ink-900">Give it to a Muse</h3>
                    <FormField label="Which Muse?">
                      {props => (
                        <select {...props} className={FIELD_INPUT_CLASS} value={muse} onChange={e => { setMuse(e.target.value as MuseId); setCopied(false); }}>
                          {MUSES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                        </select>
                      )}
                    </FormField>
                    <FormField label="Cleaned message">
                      {props => (
                        <textarea {...props} rows={5} className={`${FIELD_INPUT_CLASS} resize-y`} value={clean} onChange={e => { setClean(e.target.value); setCopied(false); }} />
                      )}
                    </FormField>
                    <p className="text-sm text-ink-600">Read it before you copy. Delete any name, number or address that is still there.</p>
                    <button type="button" className="ad-btn" disabled={!clean.trim()} onClick={() => void copyBrief()}>
                      {copied ? 'Copied. Paste it to the Muse' : `Copy for ${museLabel(muse)}`}
                    </button>
                  </section>

                  <section className="space-y-4">
                    <h3 className="serif text-xl font-medium text-ink-900">Reply to the customer</h3>
                    <FormField label="Reply">
                      {props => (
                        <textarea {...props} rows={7} maxLength={4000} className={`${FIELD_INPUT_CLASS} resize-y`} placeholder="Paste the Muse’s draft here, then check every fact." value={draft} onChange={e => setDraft(e.target.value)} />
                      )}
                    </FormField>
                    {unfinished.length > 0 && (
                      <div className="ad-note ad-note-bad" role="status">
                        Finish these before sending: {unfinished.join(', ')}
                        {unfinished.includes('[NAME]') && (
                          <button type="button" className="ad-btn ml-3" onClick={() => setDraft(d => d.split('[NAME]').join(selected.sender_name.split(/\s+/)[0]))}>Fill in the name</button>
                        )}
                      </div>
                    )}
                    <FormField label="Private note for the team" optional>
                      {props => <input {...props} maxLength={2000} className={FIELD_INPUT_CLASS} value={note} onChange={e => setNote(e.target.value)} />}
                    </FormField>
                    <div className="flex flex-wrap gap-3">
                      {selected.reply_kind === 'email' ? (
                        <button type="button" className="primary-button min-h-[48px]" disabled={busy || !canReply} onClick={() => void sendEmail()}>{busy ? 'Working…' : 'Send email'}</button>
                      ) : canReply ? (
                        <a className="primary-button min-h-[48px]" href={whatsAppReplyUrl(selected.reply_contact, draft.trim())} target="_blank" rel="noopener noreferrer">Open in WhatsApp</a>
                      ) : (
                        <button type="button" className="primary-button min-h-[48px]" disabled>Open in WhatsApp</button>
                      )}
                      <button type="button" className="ad-btn" disabled={busy} onClick={() => void saveAndClose(selected.status === 'new' ? 'drafting' : selected.status, 'Draft saved.')}>Save draft</button>
                      <button type="button" className="ad-btn" disabled={busy} onClick={() => void saveAndClose('answered', 'Marked as answered.')}>Mark as answered</button>
                      <button type="button" className="ad-btn" disabled={busy} onClick={() => void saveAndClose('closed', 'Message closed.')}>Close without reply</button>
                    </div>
                    {selected.reply_kind === 'phone' && <p className="text-sm text-ink-600">WhatsApp opens with the reply written. After you press send there, come back and choose “Mark as answered”.</p>}
                  </section>

                  <button type="button" className="ad-btn" disabled={busy} onClick={() => void erase()}>Erase personal details</button>
                </>
              )}
            </div>
          )}
        </FocusedDrawer>
      </main>
      <SiteFooter />
    </div>
  );
}
