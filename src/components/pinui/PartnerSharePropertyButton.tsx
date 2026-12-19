'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import { hasStoredSession, loadBrowserSupabase } from '@/lib/browser-supabase-lazy';

export function PartnerSharePropertyButton({ propertyId }: { propertyId: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Only a signed-in partner ever sees this button, so anonymous visitors (most of them) skip the lookup and never
    // load the Supabase client for it.
    if (!hasStoredSession()) return;
    let active = true;
    void (async () => {
      const db = await loadBrowserSupabase();
      if (!db || !active) return;
      const { data } = await db.auth.getUser();
      if (!data.user) return;
      const [{ data: profile }, { data: membership }] = await Promise.all([
        db.from('profiles').select('role,account_status').eq('id', data.user.id).maybeSingle(),
        db.from('partner_network_memberships').select('status').eq('user_id', data.user.id).maybeSingle(),
      ]);
      if (!active) return;
      const allowed = profile?.account_status !== 'suspended' &&
        (profile?.role === 'admin' || profile?.role === 'partner' || membership?.status === 'active');
      setVisible(Boolean(allowed));
    })();
    return () => { active = false; };
  }, []);

  if (!visible) return null;
  const href = `/partners/marketing?property=${encodeURIComponent(propertyId)}`;
  return (
    <Link href={href} className="pin-property-share" aria-label="Share this property">
      <Share2 size={15} aria-hidden="true" />
      Share this property
    </Link>
  );
}
