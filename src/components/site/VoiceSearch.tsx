'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { parseVoiceQuery, voiceChips, voiceSearchHref } from '@/lib/voice-search';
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

  useEffect(() => () => stopTracks(), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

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
        <svg width={variant === 'icon' ? 22 : 18} height={variant === 'icon' ? 22 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        {variant === 'pill' && <span>Search by voice</span>}
      </button>
      {open && (
        <div className="vs-backdrop" onMouseDown={e => e.target === e.currentTarget && close()}>
          <div className="vs-sheet" role="dialog" aria-modal="true" aria-label="Search by voice">
            <div className="vs-head">
              <h2>Tell Horatio what you need</h2>
              <button type="button" className="vs-x" onClick={close} aria-label="Close">×</button>
            </div>
            <p className="vs-hint">Try: “A shortlet in Ikoyi, 2 bedroom, below 200,000.”</p>

            {canRecord && (
              <button
                type="button"
                className={`vs-mic${phase === 'listening' ? ' is-live' : ''}`}
                disabled={phase === 'working'}
                onClick={() => (phase === 'listening' ? stop() : void start())}
                aria-pressed={phase === 'listening'}
              >
                {phase === 'listening' ? 'Tap to finish' : phase === 'working' ? 'Listening back…' : 'Tap and speak'}
              </button>
            )}

            <label className="vs-field">
              <span>{canRecord ? 'What we heard (edit if wrong)' : 'Type what you need'}</span>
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
