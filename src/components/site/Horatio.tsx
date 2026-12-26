'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Mic, SendHorizontal, Trash2, X } from 'lucide-react';
import { greetingForHour } from '@/lib/lagosClock';
import { HoratioFace } from './HoratioFace';
import { HoratioTeamForm } from './HoratioTeamForm';
import { useModalFocus } from './use-modal-focus';
import { canRecordVoice, useVoiceNote } from './use-voice-note';
import './horatio.css';

export interface HoratioMessage {
  id: string;
  role: 'user' | 'horatio';
  text: string;
  links?: Array<{ label: string; href: string }>;
}

/** Horatio himself, flat. Used wherever he speaks or can be called. Under 32px only his face is drawn. */
export function HoratioMark({ size = 40 }: { size?: number }) {
  return (
    <span className="ho-mark" style={{ width: size, height: size }} aria-hidden="true">
      <HoratioFace close={size < 32} />
    </span>
  );
}

export function HoratioPanel({
  messages,
  suggestions,
  onAsk,
  onClose,
}: {
  messages: HoratioMessage[];
  suggestions: readonly string[];
  onAsk: (question: string) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [toTeam, setToTeam] = useState(false);
  const panel = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const latest = useRef<HTMLDivElement | null>(null);
  const [canRecord] = useState(canRecordVoice);
  const voice = useVoiceNote(onAsk);
  useModalFocus(panel, true, onClose, field);

  const started = messages.length > 0;
  const lastAsked = messages.filter(m => m.role === 'user').at(-1)?.text ?? '';
  const lastQuestion = messages.map(m => m.role).lastIndexOf('user');
  const asked = new Set(messages.filter(m => m.role === 'user').map(m => m.text));
  const remaining = suggestions.filter(s => !asked.has(s));

  // Bring the newest question to the top, so its answer is read from the start.
  useEffect(() => {
    if (started) latest.current?.scrollIntoView({ block: 'start' });
  }, [messages.length, started]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim()) return;
    onAsk(input);
    setInput('');
  }

  // One round button: it records while the field is empty, sends while recording, and sends once you type.
  const listening = voice.phase === 'listening';
  const working = voice.phase === 'working';
  const speak = canRecord && !input.trim();

  return (
    <div role="dialog" aria-modal="true" aria-label="Horatio — HAMLET Lagos concierge" className="ho-layer">
      <div className="ho-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={panel} tabIndex={-1} className="ho-panel" data-started={started || toTeam || undefined}>
        <div className="ho-head">
          <HoratioMark size={48} />
          <div className="ho-head-text">
            <h2>Horatio</h2>
            <p>Lagos areas, prices and booking</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Horatio" className="ho-close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="ho-body">
          {toTeam && <HoratioTeamForm question={lastAsked} onBack={() => setToTeam(false)} onClose={onClose} />}
          {!started && !toTeam && (
            <div className="ho-welcome">
              <p className="ho-welcome-title">{greetingForHour(new Date().getHours())} What would you like to know?</p>
              <ul className="ho-starters">
                {suggestions.map(prompt => (
                  <li key={prompt}>
                    <button type="button" onClick={() => onAsk(prompt)}>
                      <span>{prompt}</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div role="log" aria-live="polite" aria-label="Conversation with Horatio" className="ho-log" hidden={toTeam}>
            {messages.map((msg, index) =>
              msg.role === 'user' ? (
                <div key={msg.id} ref={index === lastQuestion ? latest : undefined} className="ho-you">
                  <p>{msg.text}</p>
                </div>
              ) : (
                <div key={msg.id} className="ho-reply">
                  <HoratioMark size={28} />
                  <div>
                    <p>{msg.text}</p>
                    {msg.links && msg.links.length > 0 && (
                      <ul className="ho-links">
                        {msg.links.map(link => (
                          <li key={link.href}>
                            <Link href={link.href} onClick={onClose}>
                              <span>{link.label}</span>
                              <ArrowRight size={16} aria-hidden="true" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ),
            )}
          </div>
          {started && !toTeam && (
            <button type="button" className="ho-handover" onClick={() => setToTeam(true)}>
              <span>Not what you needed? Send this to the team</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="ho-foot" hidden={toTeam}>
          {started && remaining.length > 0 && (
            <div className="ho-more" role="group" aria-label="More questions">
              {remaining.map(prompt => (
                <button key={prompt} type="button" onClick={() => onAsk(prompt)}>{prompt}</button>
              ))}
            </div>
          )}
          {voice.error && <p className="ho-error" role="alert">{voice.error}</p>}
          <form onSubmit={onSubmit} className="ho-form" data-voice={voice.phase === 'idle' ? undefined : voice.phase}>
            {listening && (
              <button type="button" className="ho-bin" onClick={voice.cancel} aria-label="Delete voice note">
                <Trash2 size={18} aria-hidden="true" />
              </button>
            )}
            <p className="ho-status" role="status">
              {listening ? 'Listening…' : working ? 'Reading your voice note…' : ''}
            </p>
            {listening && <span className="ho-time" aria-hidden="true">0:{String(voice.seconds).padStart(2, '0')}</span>}
            <input
              ref={field}
              hidden={voice.phase !== 'idle'}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={canRecord ? 'Type, or tap the mic' : 'Ask about areas, prices or booking'}
              aria-label="Ask Horatio a question"
              autoComplete="off"
            />
            {speak ? (
              <button
                key="act"
                type="button"
                className="ho-act"
                aria-label={listening ? 'Send voice note' : 'Record a voice note'}
                aria-disabled={working || undefined}
                onClick={() => {
                  if (listening) voice.stop();
                  else if (!working) void voice.start();
                }}
              >
                {listening ? <SendHorizontal size={18} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
              </button>
            ) : (
              <button key="act" type="submit" className="ho-act" aria-label="Send question" disabled={!input.trim()}>
                <SendHorizontal size={18} aria-hidden="true" />
              </button>
            )}
          </form>
          <p className="ho-note">
            {voice.phase === 'idle' ? (
              <>General guidance. Need a person? <button type="button" onClick={() => setToTeam(true)}>Message the team</button></>
            ) : (
              'Your voice is turned into text and is not stored.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
