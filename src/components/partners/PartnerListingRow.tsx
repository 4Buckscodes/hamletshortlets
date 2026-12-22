'use client';

import Link from 'next/link';
import { CalendarDays, Ellipsis, ExternalLink, Network, PauseCircle, Pencil, PlayCircle, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PartnerShareActions, type ShareableStaySummary } from '@/components/share/PartnerShareActions';
import { StatusPill } from '@/components/ui/StatusPill';
import { statusEntry } from '@/lib/statusLabels';

export interface PartnerListing {
  id: string;
  title: string;
  area: string;
  nightly_rate: number;
  status: string;
  image_urls?: string[] | null;
  allow_partner_sharing?: boolean;
}

/**
 * One listing as a compact row: photo, name, status, the one action that fits its status, and a menu for the rest.
 */
export function PartnerListingRow({
  listing: p,
  share,
  statusLabel,
  busy,
  canSetSharing,
  onTogglePause,
  onToggleSharing,
}: {
  listing: PartnerListing;
  share: ShareableStaySummary;
  statusLabel: string;
  busy: boolean;
  canSetSharing: boolean;
  onTogglePause: () => void;
  onToggleSharing: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.scrollIntoView({ block: 'nearest' });
    const onPointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const edit = `/partners/properties/${encodeURIComponent(p.id)}/edit`;
  const live = p.status === 'approved';
  const paused = p.status === 'paused';
  const unfinished = ['needs_correction', 'draft'].includes(p.status);
  const photo = p.image_urls?.[0];
  const panelId = `listing-menu-${p.id}`;

  return (
    <li className="lr-row">
      {photo ? (
        <span className="lr-photo" style={{ backgroundImage: `url("${photo}")` }} aria-hidden="true" />
      ) : (
        <span className="lr-photo lr-photo-empty">No photo</span>
      )}
      <div className="lr-text">
        <h3><Link href={edit}>{p.title}</Link></h3>
        <p>{p.area} · <span className="lr-rate">₦{Number(p.nightly_rate || 0).toLocaleString('en-NG')}<small>/night</small></span></p>
        <StatusPill tone={statusEntry(p.status).tone}>{statusLabel}</StatusPill>
      </div>

      <div className="lr-actions">
        {live ? (
          <Link className="lr-main" href={`/partners/marketing?property=${encodeURIComponent(p.id)}#studio`} aria-label={`Share ${p.title}`} title="Share">
            <Share2 size={18} aria-hidden="true" /><span>Share</span>
          </Link>
        ) : paused ? (
          <button className="lr-main" type="button" disabled={busy} onClick={onTogglePause} aria-label={`Resume ${p.title}`} title="Resume">
            <PlayCircle size={18} aria-hidden="true" /><span>Resume</span>
          </button>
        ) : (
          <Link className="lr-main" href={edit} aria-label={`${unfinished ? 'Finish' : 'Edit'} ${p.title}`} title={unfinished ? 'Finish' : 'Edit'}>
            <Pencil size={18} aria-hidden="true" /><span>{unfinished ? 'Finish' : 'Edit'}</span>
          </Link>
        )}

        <div className="lr-menu" ref={menuRef}>
          <button
            ref={toggleRef}
            className="lr-toggle"
            type="button"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            aria-label={`More for ${p.title}`}
            onClick={() => setOpen(value => !value)}
          >
            <Ellipsis size={20} aria-hidden="true" />
          </button>
          {open && (
            <div className="lr-panel" id={panelId} ref={panelRef}>
              {live && (
                <div className="lr-share">
                  <PartnerShareActions compact stay={share} />
                </div>
              )}
              <ul>
                <li><Link href={edit}><Pencil size={17} aria-hidden="true" />Edit listing</Link></li>
                <li><Link href={`/partners/availability?property=${encodeURIComponent(p.id)}`}><CalendarDays size={17} aria-hidden="true" />Calendar</Link></li>
                {live && <li><Link href={`/stays/${encodeURIComponent(p.id)}`}><ExternalLink size={17} aria-hidden="true" />See guest page</Link></li>}
                {live && canSetSharing && (
                  <li>
                    <button type="button" role="switch" aria-checked={p.allow_partner_sharing !== false} disabled={busy} onClick={onToggleSharing}>
                      <Network size={17} aria-hidden="true" />Other partners can share
                      <b>{p.allow_partner_sharing === false ? 'Off' : 'On'}</b>
                    </button>
                  </li>
                )}
                {live && (
                  <li>
                    <button type="button" disabled={busy} onClick={() => { setOpen(false); onTogglePause(); }}>
                      <PauseCircle size={17} aria-hidden="true" />Pause listing
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
