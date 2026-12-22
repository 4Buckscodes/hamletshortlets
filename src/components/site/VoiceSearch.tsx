'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { parseVoiceQuery, voiceChips, voiceSearchHref } from '@/lib/voice-search';
import { Mic, Square, X } from 'lucide-react';
import { HoratioMark } from './Horatio';
import { useModalFocus } from './use-modal-focus';
import './voice-search.css';

type Phase = 'idle' | 'listening' | 'working';
const MAX_SECONDS = 15;

/** Speak or type a request; check what was understood; then search. */
export function VoiceSearch({ className = '', variant = 'pill' }: { className?: string; variant?: 'pill' | 'icon' }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [canRecord, setCanRecord] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);

  useEffect(() => () => stopTracks(), []);
  useModalFocus(sheet, open, close);

  function stopTracks() {
    if (timer.current) window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
  }

  function openSheet() {
    setCanRecord(Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined');
    setOpen(true);
  }

  function close() {
    if (recorder.current?.state === 'recording') { recorder.current.onstop = null; recorder.current.stop(); }
    stopTracks();
    setPhase('idle');
    setOpen(false);
  }

  async function start() {
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      chunks.current = [];
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      rec.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => void transcribe(rec.mimeType);
      rec.start();
      setPhase('listening');
      timer.current = window.setTimeout(() => stop(), MAX_SECONDS * 1000);
    } catch {
      setError('We could not use the microphone. Allow it in your browser, or type your search below.');
      setPhase('idle');
    }
  }

  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stopTracks();
    setPhase('working');
  }

  async function transcribe(mime: string) {
    const blob = new Blob(chunks.current, { type: mime || 'audio/webm' });
    const form = new FormData();
    form.set('audio', blob);
    try {
      const res = await fetch('/api/public/voice-search/transcribe', { method: 'POST', body: form });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'We could not understand that.');
      if (!data.text) throw new Error('We did not catch anything. Try again.');
      setText(data.text);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not understand that.');
    } finally {
      setPhase('idle');
    }
  }

  const filters = parseVoiceQuery(text);
  const chips = voiceChips(filters);

  return (
    <>
      <button type="button" className={`${variant === 'icon' ? 'vs-icon' : 'vs-trigger'} ${className}`} onClick={openSheet} aria-label="Search by voice" title="Search by voice">
        <Mic size={variant === 'icon' ? 22 : 18} strokeWidth={1.8} aria-hidden="true" />
        {variant === 'pill' && <span>Search by voice</span>}
      </button>
      {open && (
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
        </div>
      )}
    </>
  );
}
