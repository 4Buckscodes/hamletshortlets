'use client';

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { parseVoiceQuery, voiceChips, voiceSearchHref } from '@/lib/voice-search';
import { Mic, Square, X } from 'lucide-react';
import { HoratioMark } from './Horatio';
import { useModalFocus } from './use-modal-focus';
import { canRecordVoice, useVoiceNote } from './use-voice-note';
import './voice-search.css';

/** Speak or type a request; check what was understood; then search. */
export function VoiceSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [canRecord, setCanRecord] = useState(false);
  const { phase, error, start, stop, cancel } = useVoiceNote(setText);
  const sheet = useRef<HTMLDivElement | null>(null);
  useModalFocus(sheet, open, close);

  function openSheet() {
    setCanRecord(canRecordVoice());
    setOpen(true);
  }

  function close() {
    cancel();
    setOpen(false);
  }

  const filters = parseVoiceQuery(text);
  const chips = voiceChips(filters);

  return (
    <>
      <button type="button" className="vs-icon" onClick={openSheet} aria-label="Search by voice" title="Search by voice">
        <Mic size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>
      {/* On the page body: inside the search bar its blurred background would trap the full-screen layer. */}
      {open && createPortal(
        <div className="vs-backdrop" onMouseDown={e => e.target === e.currentTarget && close()}>
          <div ref={sheet} tabIndex={-1} className="vs-sheet" role="dialog" aria-modal="true" aria-label="Search by voice">
            <div className="vs-head">
              <HoratioMark />
              <h2>Tell Horatio what you need</h2>
              <button type="button" className="vs-x" onClick={close} aria-label="Close"><X size={20} aria-hidden="true" /></button>
            </div>
            <p className="vs-hint">Try: “A shortlet in Ikoyi, 2 bedroom, below 200,000.”</p>

            {canRecord && (
              <div className="vs-speak">
                <button
                  type="button"
                  className={`vs-mic${phase === 'listening' ? ' is-live' : ''}`}
                  disabled={phase === 'working'}
                  onClick={() => (phase === 'listening' ? stop() : void start())}
                  aria-pressed={phase === 'listening'}
                  aria-label={phase === 'listening' ? 'Stop and use what I said' : 'Start speaking'}
                >
                  {phase === 'listening' ? <Square size={22} fill="currentColor" aria-hidden="true" /> : <Mic size={28} aria-hidden="true" />}
                </button>
                <p role="status">
                  {phase === 'listening' ? 'Listening. Tap when you finish.' : phase === 'working' ? 'Turning your words into a search…' : 'Tap and speak'}
                </p>
              </div>
            )}

            <label className="vs-field">
              <span>{canRecord ? 'Or type it, and fix anything we misheard' : 'Type what you need'}</span>
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="e.g. shortlet in Shomolu below 100,000"
                maxLength={300}
              />
            </label>

            {error && <p className="vs-error" role="alert">{error}</p>}

            {text.trim() && (
              <div className="vs-result" aria-live="polite">
                {chips.length > 0 ? (
                  <ul className="vs-chips">{chips.map(c => <li key={c.key}>{c.label}</li>)}</ul>
                ) : (
                  <p className="vs-muted">We did not pick out an area or price. We will show all stays.</p>
                )}
              </div>
            )}

            <div className="vs-actions">
              <button type="button" className="vs-go" disabled={!text.trim() || phase !== 'idle'} onClick={() => { setOpen(false); router.push(voiceSearchHref(filters)); }}>
                Search stays
              </button>
              <p className="vs-privacy">Your voice is sent to be turned into text and is not stored.</p>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
