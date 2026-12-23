'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type VoicePhase = 'idle' | 'listening' | 'working';
export const MAX_VOICE_SECONDS = 15;

export const canRecordVoice = () =>
  typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';

/** Records a short voice note and hands back the words. Shared by voice search and the Horatio panel. */
export function useVoiceNote(onText: (text: string) => void) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const clock = useRef<number | null>(null);
  /** Changes on every start and cancel, so a late microphone or transcript from an older note is ignored. */
  const take = useRef(0);
  const done = useRef(onText);
  useEffect(() => {
    done.current = onText;
  }, [onText]);

  const release = useCallback(() => {
    if (clock.current) window.clearInterval(clock.current);
    clock.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }, []);

  /** Throws the recording away. Nothing is sent. */
  const cancel = useCallback(() => {
    take.current += 1;
    if (recorder.current?.state === 'recording') {
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    release();
    setPhase('idle');
  }, [release]);

  useEffect(() => cancel, [cancel]);

  const stop = useCallback(() => {
    if (recorder.current?.state !== 'recording') return;
    setPhase('working');
    recorder.current.stop();
    release();
  }, [release]);

  const start = useCallback(async () => {
    const id = (take.current += 1);
    setError('');
    setSeconds(0);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (take.current !== id) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = media;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      rec.ondataavailable = e => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = async () => {
        try {
          const text = await transcribe(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
          if (take.current === id) done.current(text);
        } catch (caught) {
          if (take.current === id) setError(caught instanceof Error ? caught.message : 'We could not understand that.');
        } finally {
          if (take.current === id) setPhase('idle');
        }
      };
      rec.start();
      setPhase('listening');
      const began = Date.now();
      clock.current = window.setInterval(() => {
        const passed = Math.floor((Date.now() - began) / 1000);
        setSeconds(passed);
        if (passed >= MAX_VOICE_SECONDS) stop();
      }, 250);
    } catch {
      if (take.current !== id) return;
      release();
      setError('We could not use the microphone. Allow it in your browser, or type instead.');
      setPhase('idle');
    }
  }, [release, stop]);

  return { phase, error, seconds, start, stop, cancel };
}

async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  form.set('audio', audio);
  const res = await fetch('/api/public/voice-search/transcribe', { method: 'POST', body: form });
  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok) throw new Error(data.error || 'We could not understand that.');
  // Noise or silence can come back as a lone full stop.
  if (!data.text || !/[\p{L}\p{N}]/u.test(data.text)) throw new Error('We did not catch anything. Try again.');
  return data.text;
}
