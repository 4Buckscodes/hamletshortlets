'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Share2 } from 'lucide-react';
import { hasStoredSession, loadBrowserSupabase } from '@/lib/browser-supabase-lazy';
import { buildPartnerPropertyTrackingUrl, buildPropertyCanonicalShareUrl, normalizeShareToken } from '@/lib/share-engine';

let accessCheck: Promise<boolean> | null = null;

/** Asked once for the whole page, however many cards are on it, and again after a minute. */
function canShareAsPartner(): Promise<boolean> {
  if (!accessCheck) {
    accessCheck = lookUpAccess().catch(() => false);
    window.setTimeout(() => { accessCheck = null; }, 60_000);
  }
  return accessCheck;
}

async function lookUpAccess(): Promise<boolean> {
  const db = await loadBrowserSupabase();
  if (!db) return false;
  const { data } = await db.auth.getUser();
  if (!data.user) return false;
  const [{ data: profile }, { data: membership }] = await Promise.all([
    db.from('profiles').select('role,account_status').eq('id', data.user.id).maybeSingle(),
    db.from('partner_network_memberships').select('status').eq('user_id', data.user.id).maybeSingle(),
  ]);
  return profile?.account_status !== 'suspended' &&
    (profile?.role === 'admin' || profile?.role === 'partner' || membership?.status === 'active');
}

/** The link to send. HAMLET listings get the partner's own tracked link, so the booking is credited to them. */
async function createShareUrl(propertyId: string): Promise<string> {
  const origin = window.location.origin;
  // Outside listings have no tracked link; the marketing studio shares the plain one too.
  if (propertyId.startsWith('rayprop:')) return buildPropertyCanonicalShareUrl(propertyId.slice('rayprop:'.length), origin);
  const db = await loadBrowserSupabase();
  if (!db) throw new Error('Sharing is not available right now.');
  const { data, error } = await db.rpc('record_partner_share_action', {
    target_property_id: propertyId,
    action_type: 'share_initiated',
    event_metadata: { source: 'quick_share' },
    client_idempotency_key: null,
  });
  const token = normalizeShareToken((data as { share_token?: string } | null)?.share_token);
  // Never fall back to an uncredited link without saying so.
  if (error || !token) throw new Error('Could not create your link. Try again.');
  return buildPartnerPropertyTrackingUrl(propertyId, token, origin);
}

/** A small round button, seen only by signed-in partners: one tap opens the phone's share menu, or copies the link. */
export function PartnerSharePropertyButton({ propertyId, title, location, className = '' }: { propertyId: string; title: string; location: string; className?: string }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const readyUrl = useRef('');

  useEffect(() => {
    // Anonymous visitors (most of them) skip the lookup and never load the Supabase client for it.
    if (!hasStoredSession()) return;
    let active = true;
    void canShareAsPartner().then(allowed => { if (active) setVisible(allowed); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 2600);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function share() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      readyUrl.current ||= await createShareUrl(propertyId);
      const url = readyUrl.current;
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, text: `${title}, ${location}. See it on HAMLET:`, url });
      } else {
        await navigator.clipboard.writeText(url);
        setMessage('Link copied');
      }
    } catch (caught) {
      const name = caught instanceof DOMException ? caught.name : '';
      // Closing the share menu is not an error. A slow connection can outlast the tap: the link is ready, so the next tap is instant.
      if (name === 'NotAllowedError') setMessage('Link ready. Tap again');
      else if (name !== 'AbortError') setMessage(caught instanceof Error && !name ? caught.message : 'Could not share. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!visible) return null;
  return (
    <span className={`pin-share ${className}`}>
      <button type="button" className="pin-share-button" onClick={() => void share()} aria-label={`Share ${title}`} title="Share" aria-busy={busy}>
        <span aria-hidden="true">
          {busy ? <Loader2 size={17} className="animate-spin" /> : message === 'Link copied' ? <Check size={17} /> : <Share2 size={17} />}
        </span>
      </button>
      <span role="status" className="pin-share-message">{message}</span>
    </span>
  );
}
