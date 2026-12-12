/**
 * HAMLET helpers for Motion Canvas: brand palette and fonts, and timing helpers that read the
 * voice timings generated for Remotion (../remotion/src/vo/timings.ts), so animations land on
 * the spoken words. Canvas is 1080x1920; (0,0) is the centre, y grows downward.
 * Keep content above y = 560: the burned-in captions sit at about y = 650-800.
 */
import {ThreadGenerator, useTime, waitFor} from '@motion-canvas/core';
import {TIMINGS} from '../../remotion/src/vo/timings';
import './fonts.css';

export const C = {
  night: '#04070d', ink: '#0e1f3b', navy: '#16223a', paper: '#f4f3ef', sand: '#eae8e1',
  gold: '#e2be6e', goldDeep: '#b8923a', muted: '#a5aebf', ok: '#2f8a57', no: '#c2584a',
};
export const SERIF = 'Newsreader';
export const SANS = 'Hanken';

export const lines = (vid: string) => TIMINGS[vid].lines;
export const total = (vid: string) => TIMINGS[vid].total;

/** Absolute time a beat starts (voice line i, minus the usual 0.12 s lead), plus d. */
export const beat = (vid: string, i: number, d = 0) => lines(vid)[i].start - 0.12 + d;

/** Absolute time a word of line i is spoken (first word starting with `w`, case-insensitive). */
export const word = (vid: string, i: number, w: string) => {
  const l = lines(vid)[i];
  const hit = (l.words ?? []).find(x => x.w.toLowerCase().replace(/[^\w']/g, '').startsWith(w.toLowerCase()));
  return l.start + (hit?.s ?? 0);
};

/** Wait until absolute time t (seconds from the start of the scene). */
export function* until(t: number): ThreadGenerator {
  const dt = t - useTime();
  if (dt > 1 / 60) yield* waitFor(dt);
}
