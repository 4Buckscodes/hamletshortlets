'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Share2 } from 'lucide-react';
import { hasStoredSession, loadBrowserSupabase } from '@/lib/browser-supabase-lazy';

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

/** A small round button, seen only by signed-in partners. It opens the media and share page with this stay ready for a flyer. */
export function PartnerSharePropertyButton({ propertyId, title, className = '' }: { propertyId: string; title: string; className?: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Anonymous visitors (most of them) skip the lookup and never load the Supabase client for it.
    if (!hasStoredSession()) return;
    let active = true;
    void canShareAsPartner().then(allowed => { if (active) setVisible(allowed); });
    return () => { active = false; };
  }, []);

  if (!visible) return null;
  return (
    <Link
      href={`/partners/marketing?property=${encodeURIComponent(propertyId)}`}
      className={`pin-share ${className}`}
      aria-label={`Make a flyer and share ${title}`}
      title="Make a flyer and share"
    >
      <span aria-hidden="true"><Share2 size={17} /></span>
    </Link>
  );
}
