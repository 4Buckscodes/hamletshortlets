'use client';

import '@/components/stay-file/stay-file.css';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HmSeal } from '@/components/stay-file/HmSeal';
import { getBrowserSupabase, isMissingSchemaObjectError } from '@/lib/next-supabase';
import {
  buildStayFile,
  canOpenStayFile,
  type StayFile,
  type StayFileHostPayload,
  type StayFileInput,
  type WayfinderPayload,
} from '@/lib/stayFile';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; title: string; message: string }
  | { kind: 'ready'; file: StayFile };

const BOOKING_COLUMNS =
  'id,reference,check_in,check_out,guest_count,status,accommodation_subtotal,mandatory_total,hamlet_guest_fee,guest_total,refundable_deposit';

function Wordmark() {
  return (
    <span className="sf-wordmark" aria-label="HAMLET">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z" fill="var(--hm-text)" />
        <path d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z" fill="var(--hm-text)" />
        <path d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z" fill="var(--hm-gold)" />
      </svg>
      <span>HAMLET</span>
    </span>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');
}

export default function StayFilePage() {
  const params = useParams<{ reference: string }>();
  const reference = decodeURIComponent(String(params?.reference ?? ''));
  const db = useMemo(() => getBrowserSupabase(), []);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!db) {
      setState({ kind: 'error', title: 'Stay File unavailable', message: 'Account access is not configured on this deployment.' });
      return;
    }
    const { data: session } = await db.auth.getSession();
    if (!session.session) {
      window.location.assign(`/signin?next=${encodeURIComponent(`/account/bookings/${reference}/stay-file`)}`);
      return;
    }

    const { data: row, error } = await db.from('bookings').select(BOOKING_COLUMNS).eq('reference', reference).maybeSingle();
    if (error || !row) {
      setState({ kind: 'error', title: 'We could not find this booking', message: 'Check the reference, or open the booking from your account.' });
      return;
    }
    const booking = row as unknown as StayFileInput['booking'];
    if (!canOpenStayFile(booking.status)) {
      setState({
        kind: 'error',
        title: 'Your Stay File is not ready yet',
        message: 'It opens once your booking is confirmed and paid. Until then, the booking page shows what happens next.',
      });
      return;
    }

    const [wayfinderResult, hostResult, profileResult] = await Promise.all([
      db.rpc('get_guest_booking_wayfinder', { target_booking_id: booking.id }),
      db.rpc('get_guest_booking_stay_file', { target_booking_id: booking.id }),
      db.from('profiles').select('full_name').eq('id', session.session.user.id).maybeSingle(),
    ]);
    // A missing guide is normal: the file still opens with what the booking record holds.
    let wayfinder: WayfinderPayload | null = null;
    if (wayfinderResult.error) {
      if (!isMissingSchemaObjectError(wayfinderResult.error)) wayfinder = null;
    } else {
      wayfinder = (wayfinderResult.data ?? null) as WayfinderPayload | null;
    }
    // The host sections are optional: a function not deployed yet, or any error, leaves them out.
    const host =
      hostResult.error || isMissingSchemaObjectError(hostResult.error)
        ? null
        : ((hostResult.data ?? null) as StayFileHostPayload | null);
    const fullName = String((profileResult.data as { full_name?: string } | null)?.full_name ?? '').trim();

    setState({
      kind: 'ready',
      file: buildStayFile({ booking, wayfinder, host, guestFirstName: fullName.split(/\s+/)[0] || null }),
    });
  }, [db, reference]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function copyAddress(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (state.kind !== 'ready') {
    return (
      <div className="sf-root">
        <div className="sf-state" role={state.kind === 'error' ? 'alert' : 'status'}>
          {state.kind === 'loading' ? (
            <p>Opening your Stay File…</p>
          ) : (
            <>
              <h1>{state.title}</h1>
              <p>{state.message}</p>
              <Link href="/account/bookings" className="sf-btn">Back to your bookings</Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const f = state.file;
  const hasArrivalDetail = f.arrival.length > 0 || f.arrivalSteps.length > 0 || f.codes.rows.length > 0 || f.codes.unlockAt;

  return (
    <div className="sf-root">
      <div className="sf-toolbar">
        <div className="sf-toolbar-in">
          <Link className="sf-toolbar-back" href="/account/bookings">Your bookings</Link>
          <div className="sf-toolbar-actions">
            {f.address && (
              <button type="button" className={`sf-btn sf-btn-ghost${copied ? ' is-done' : ''}`} onClick={() => void copyAddress(f.address!.copyText)}>
                {copied ? 'Copied' : 'Copy address'}
              </button>
            )}
            <button type="button" className="sf-btn" onClick={() => window.print()}>Save as PDF</button>
          </div>
        </div>
      </div>

      <main className="sf-sheet">
        <div className="sf-pad">
          <header className="sf-head">
            <Wordmark />
            <p className="sf-file-meta">Stay File · <b>{f.reference}</b></p>
          </header>

          <section className={`sf-hero${f.verification ? '' : ' sf-hero--solo'}`}>
            <div>
              {f.kicker && <p className="sf-kicker">{f.kicker}</p>}
              <h1>{f.guestFirstName ? `${f.guestFirstName}, your stay is ready.` : 'Your stay is ready.'}</h1>
              <p className="sf-lede">{f.title}</p>
              <p className="sf-lede-sub">
                {[f.areaLine, f.nights ? `${f.nights} ${f.nights === 1 ? 'night' : 'nights'}` : ''].filter(Boolean).join(' · ')}
              </p>
            </div>
            {f.verification && (
              <div className="sf-seal-block">
                <HmSeal />
                <p className="sf-seal-caption">
                  <strong>Arrival guide verified {f.verification.date}</strong>
                  What HAMLET checked before confirming:
                </p>
                <ul className="sf-checks">
                  {f.verification.checks.map(check => (
                    <li key={check.label} className={check.done ? '' : 'is-open'}>
                      {check.label}{check.done ? '' : ' (not done)'}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <dl className="sf-meta">
            <div><dt>Check-in</dt><dd>{f.checkIn}</dd></div>
            <div><dt>Check-out</dt><dd>{f.checkOut}</dd></div>
            <div><dt>Guests</dt><dd>{f.guestsLabel}</dd></div>
            <div><dt>Reference</dt><dd>{f.reference}</dd></div>
          </dl>

          <div className="sf-body">
            {(f.address || hasArrivalDetail || f.contact) && (
              <section className="sf-section" id="before">
                <h2>Before you land</h2>
                <div className="sf-cols">
                  <div>
                    {f.address && (
                      <>
                        <h3 className="sf-label">The address</h3>
                        <address className="sf-address">
                          {f.address.lines.map((line, i) => (<span key={line}>{i > 0 && <br />}{line}</span>))}
                          {f.areaLine && <><br />{f.areaLine}</>}
                        </address>
                        {f.address.landmark && <p className="sf-note"><strong>Landmarks.</strong> {f.address.landmark}</p>}
                      </>
                    )}
                  </div>
                  <div>
                    {f.arrival.length > 0 && (
                      <>
                        <h3 className="sf-label">Getting in</h3>
                        <dl className="sf-rows sf-rows--stack">
                          {f.arrival.map(row => (<div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>))}
                        </dl>
                      </>
                    )}
                    {f.codes.rows.length > 0 && (
                      <dl className="sf-rows" style={{ marginTop: 16 }}>
                        {f.codes.rows.map(row => (<div key={row.label}><dt>{row.label}</dt><dd className="sf-code">{row.value}</dd></div>))}
                      </dl>
                    )}
                    {f.codes.unlockAt && (
                      <p className="sf-note">
                        Access codes appear here from{' '}
                        {new Date(f.codes.unlockAt).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })}{' '}
                        Lagos time. Open this page again then.
                      </p>
                    )}
                  </div>
                </div>

                {f.arrivalSteps.length > 0 && (
                  <dl className="sf-rows sf-rows--stack" style={{ marginTop: 22 }}>
                    {f.arrivalSteps.map(row => (<div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>))}
                  </dl>
                )}

                {f.contact && (
                  <div className="sf-host">
                    <div className="sf-monogram" aria-hidden="true">{initials(f.contact.name)}</div>
                    <div>
                      <p className="sf-host-name">{f.contact.name}{f.contact.role ? ` · ${f.contact.role}` : ''}</p>
                      <p className="sf-host-meta"><a href={`tel:${f.contact.phone.replace(/[^+\d]/g, '')}`}>{f.contact.phone}</a></p>
                    </div>
                  </div>
                )}
              </section>
            )}

            {f.essentials.length > 0 && (
              <section className="sf-section" id="essentials">
                <h2>The essentials</h2>
                <div className="sf-truth">
                  {f.essentials.map(item => (
                    <div className="sf-truth-row" key={item.key}>
                      <p className="sf-truth-k">{item.label}</p>
                      <div>
                        <p className="sf-truth-v">
                          {item.headline}
                          {item.chip && <span className={`sf-chip sf-chip-${item.chip.tone}`}>{item.chip.text}</span>}
                        </p>
                        {item.note && <p className="sf-truth-n">{item.note}</p>}
                      </div>
                    </div>
                  ))}
                </div>
                {f.hostSignedOff && <p className="sf-note">Confirmed by your host on {f.hostSignedOff}.</p>}
              </section>
            )}

            {(f.houseRules.length > 0 || f.quirks.length > 0) && (
              <section className="sf-section" id="house">
                <h2>The house, in plain words</h2>
                {f.houseRules.length > 0 && (
                  <ul className="sf-rules">
                    {f.houseRules.map(rule => (<li key={rule}>{rule}</li>))}
                  </ul>
                )}
                {f.quirks.length > 0 && (
                  <div className="sf-callout">
                    <p>
                      <strong>{f.quirks.length === 1 ? 'One honest quirk' : 'Honest quirks'}</strong>
                      {f.quirks.join(' ')}
                    </p>
                  </div>
                )}
              </section>
            )}

            <section className="sf-section" id="money">
              <h2>Money, clearly</h2>
              <dl className="sf-ledger">
                {f.ledger.rows.map(row => (<div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>))}
                {f.ledger.total && <div className="sf-ledger-total"><dt>{f.ledger.total.label}</dt><dd>{f.ledger.total.value}</dd></div>}
              </dl>
              {f.ledger.deposit > 0 && (
                <p className="sf-note">
                  The deposit is held, not spent. Anything taken from it for damage or missing items is agreed in writing first.
                </p>
              )}
            </section>

            {f.places.length > 0 && (
              <section className="sf-section" id="around">
                <h2>Around you</h2>
                <div className="sf-around">
                  {f.places.map(place => (
                    <div className="sf-place" key={`${place.category}-${place.name}`}>
                      <p className="sf-place-k">{[place.categoryLabel, place.distance].filter(Boolean).join(' · ')}</p>
                      <p className="sf-place-name">{place.name}</p>
                      {place.note && <p className="sf-place-meta">{place.note}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="sf-section sf-section-last" id="help">
              <p className="sf-keep">Keep this page · put it by the door</p>
              <div className="sf-emergency">
                <p className="sf-label">If something goes wrong</p>
                <h2>Tell us in writing, and call if it is urgent.</h2>
                <ol className="sf-steps">
                  {f.contact && (
                    <li>
                      <p className="sf-step-title">{f.contact.name}</p>
                      <a href={`tel:${f.contact.phone.replace(/[^+\d]/g, '')}`}>{f.contact.phone}</a>
                      <p className="sf-step-note">Your arrival contact. Start here for anything about the flat.</p>
                    </li>
                  )}
                  <li>
                    <p className="sf-step-title">HAMLET support</p>
                    <a href="mailto:hello@hamlet.rest">hello@hamlet.rest</a>
                    <p className="sf-step-note">Quote {f.reference}.</p>
                  </li>
                  <li>
                    <p className="sf-step-title">Emergency services</p>
                    <a href="tel:112">112</a>
                    <p className="sf-step-note">For safety or a crime, call this first, then tell us.</p>
                  </li>
                </ol>
                <p className="sf-emergency-foot">
                  Refunds, changes and complaints stay in writing at{' '}
                  <Link href={`/account/issues`}>hamlet.rest/account/issues</Link> so there is a record for both sides. Do not settle anything in cash.
                </p>
              </div>
            </section>
          </div>

          <footer className="sf-foot">
            <div>
              <p className="sf-foot-strong">Keep this file.</p>
              <p>Save it as a PDF or screenshot it before you travel. Access codes show only once they unlock.</p>
            </div>
            <div className="sf-foot-right"><p>HAMLET.REST · {f.reference}</p></div>
          </footer>
        </div>
      </main>
    </div>
  );
}
