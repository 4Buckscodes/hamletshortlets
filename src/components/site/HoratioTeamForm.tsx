'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { hasStoredSession, loadBrowserSupabase } from '@/lib/browser-supabase-lazy';
import { hamletWhatsAppUrl } from '@/lib/whatsapp';

async function accessToken(): Promise<string | null> {
  if (!hasStoredSession()) return null;
  try {
    const db = await loadBrowserSupabase();
    return (await db?.auth.getSession())?.data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/** Horatio hands the visitor over to people: the message waits for the team in the admin Boardroom. */
export function HoratioTeamForm({ question, onBack, onClose }: { question: string; onBack: () => void; onClose: () => void }) {
  const [message, setMessage] = useState(question);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ reference?: string } | null>(null);
  // One key for this message, so trying again on a weak connection cannot send it twice.
  const [requestKey] = useState(() => globalThis.crypto?.randomUUID?.() ?? '');
  const heading = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [sent]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const token = await accessToken();
      const response = await fetch('/api/team-messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ name, contact, message, urgent, website, requestKey }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string; reference?: string };
      if (!response.ok) throw new Error(result.error || 'Your message was not sent. Please try again.');
      setSent({ reference: result.reference });
    } catch (caught) {
      setError(
        caught instanceof TypeError
          ? 'You seem to be offline. Your message is still here, so try again.'
          : caught instanceof Error ? caught.message : 'Your message was not sent. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="ho-team">
        <h3 ref={heading} tabIndex={-1}>The team has your message</h3>
        <p>A person will read it and reply to {contact.trim()}.</p>
        {sent.reference && <p>Your message number is <strong>{sent.reference}</strong>.</p>}
        {urgent && (
          <p>As this is urgent, please also <a href={hamletWhatsAppUrl(message)} target="_blank" rel="noopener noreferrer">message us on WhatsApp</a>. If anyone is in danger, call <a href="tel:112">112</a>.</p>
        )}
        <button type="button" className="ho-team-back" onClick={onBack}>Back to Horatio</button>
      </div>
    );
  }

  return (
    <form className="ho-team" onSubmit={onSubmit}>
      <h3 ref={heading} tabIndex={-1}>Send this to the team</h3>
      <label>
        Your message
        <textarea required minLength={10} maxLength={1500} rows={4} value={message} onChange={e => setMessage(e.target.value)} />
      </label>
      <label>
        Your name
        <input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
      </label>
      <label>
        Email or WhatsApp number
        <input required maxLength={254} autoComplete="email" value={contact} onChange={e => setContact(e.target.value)} />
      </label>
      <label className="ho-team-check">
        <input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />
        <span>This is urgent: it affects a stay happening now</span>
      </label>
      <label className="ho-team-trap" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
      </label>
      {error && (
        <p className="ho-error" role="alert">
          {error} <a href={hamletWhatsAppUrl(message)} target="_blank" rel="noopener noreferrer">Send it on WhatsApp</a>
        </p>
      )}
      <div className="ho-team-go">
        <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send to the team'}</button>
        <button type="button" className="ho-team-back" onClick={onBack}>Back</button>
      </div>
      <p className="ho-team-note">
        Never send card details, passwords or codes. Only the HAMLET team sees your name and contact.{' '}
        <Link href="/legal#privacy" onClick={onClose}>Privacy</Link>
      </p>
    </form>
  );
}
