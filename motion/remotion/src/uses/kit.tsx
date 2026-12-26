import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { lines, useSec } from "../kit/kit";
import { TIMINGS } from "../vo/timings";

/*
 * "What do you need a home for?" Five use-case films. Shared parts only: each film has its own look.
 * UI labels copy the live booking form ("Arrival time or requests", "Request to book", "Nothing is charged now").
 */
export const total = (vid: string) => TIMINGS[vid].total;
const norm = (w: string) => w.toLowerCase().replace(/[^\w']/g, "");

/** Absolute time (seconds) that a word of line i is spoken. No word = when the beat starts. `n` picks a repeat. */
export const at = (vid: string, i: number, word?: string, n = 0) => {
  const l = lines(vid)[i];
  if (!word) return i === 0 ? 0 : l.start - 0.12;
  const hits = (l.words ?? []).filter((x) => norm(x.w).startsWith(word));
  if (!hits[n]) throw new Error(`${vid}[${i}]: no word "${word}"`);
  return l.start + hits[n].s;
};
/** The same, as time inside that line's beat. */
export const inBeat = (vid: string, i: number) => (word?: string, n = 0) => at(vid, i, word, n) - at(vid, i);
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export const Grain: React.FC<{ o?: number }> = ({ o = 0.07 }) => {
  const f = useCurrentFrame();
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: o, mixBlendMode: "overlay" }}>
      <filter id={`ug${f % 4}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={f % 24} /></filter>
      <rect width="1080" height="1920" filter={`url(#ug${f % 4})`} />
    </svg>
  );
};

/** A room, full bleed, with a slow push. `blur` gives the depth of a phone camera behind a person. */
export const Room: React.FC<{ src: string; p?: number; zoom?: [number, number]; pos?: string; blur?: number; filter?: string }> = ({ src, p = 0, zoom = [1.06, 1.14], pos = "50% 50%", blur = 0, filter = "" }) => (
  <Img src={staticFile(`img/${src}`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: pos, scale: String(lerp(zoom[0], zoom[1], p)), filter: `${blur ? `blur(${blur}px)` : ""} ${filter}` }} />
);

/** A cast member cut out of the photo, handheld. */
export const Person: React.FC<{ n: number; x?: number; y?: number; s?: number; filter?: string; origin?: string; rot?: number }> = ({ n, x = 0, y = 0, s = 1, filter = "", origin = "50% 100%", rot = 0 }) => {
  const t = useSec();
  const bx = Math.sin(t * 1.5) * 4, by = Math.sin(t * 1.9 + 1) * 3;
  return <Img src={staticFile(`img/cast/${n}-fg.png`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transformOrigin: origin, translate: `${x + bx}px ${y + by}px`, rotate: `${rot}deg`, scale: String(s), filter: `drop-shadow(0 24px 40px rgba(0,0,0,.4)) ${filter}` }} />;
};

export const Shade: React.FC<{ top?: number; bottom?: number; c?: string }> = ({ top = 0.8, bottom = 0.85, c = "9,21,40" }) => (
  <>
    <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(${c},${top}) 0%, rgba(${c},${top * 0.55}) 20%, rgba(${c},0) 42%)` }} />
    <AbsoluteFill style={{ background: `linear-gradient(0deg, rgba(${c},${bottom}) 0%, rgba(${c},${bottom * 0.6}) 16%, rgba(${c},0) 38%)` }} />
  </>
);

/** Serif headline. rows: [text, time]; wrap words in *stars* for gold. */
export const Title: React.FC<{ rows: [string, number][]; top?: number; size?: number; align?: "left" | "center"; color?: string; gold?: string; out?: number }> = ({ rows, top = 190, size = 116, align = "left", color = C.paper, gold = C.gold2, out }) => {
  const t = useSec();
  const o = out === undefined ? 1 : 1 - seg(t, out, 0.25);
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top, textAlign: align, opacity: o }}>
      {rows.map(([txt, a], i) => {
        const p = seg(t, a, 0.5);
        return (
          <div key={i} style={{ overflow: "hidden", paddingBottom: "0.16em", marginBottom: "-0.12em" }}>
            <div style={{ fontFamily: SERIF, fontWeight: 460, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.03em", color, translate: `0 ${(1 - p) * 112}%`, opacity: p > 0 ? 1 : 0 }}>
              {txt.split(/(\*[^*]+\*)/g).filter(Boolean).map((s, j) => <span key={j} style={{ color: s.startsWith("*") ? gold : undefined }}>{s.replace(/\*/g, "")}</span>)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Label: React.FC<{ children: React.ReactNode; top: number; left?: number; right?: number; o?: number }> = ({ children, top, left, right, o = 1 }) => (
  <div style={{ position: "absolute", top, left: left ?? (right === undefined ? 70 : undefined), right, opacity: o, fontFamily: SANS, fontWeight: 700, fontSize: 28, color: C.paper, background: "rgba(9,21,40,.72)", border: "2px solid rgba(255,255,255,.28)", borderRadius: 999, padding: "8px 20px" }}>{children}</div>
);

/** The booking form as it looks on the site: dates, guests, the optional note to the host, and the button. */
export const RequestCard: React.FC<{ top: number; show: number; dates: string; guests: string; note?: string; type?: [number, number]; send: number }> = ({ top, show, dates, guests, note, type = [0, 1], send }) => {
  const t = useSec();
  const p = seg(t, show, 0.55, E.out);
  const n = note ? Math.round(note.length * clamp((t - type[0]) / Math.max(0.1, type[1] - type[0]))) : 0;
  const press = seg(t, send - 0.12, 0.12) * (1 - seg(t, send, 0.18));
  const sent = seg(t, send + 0.12, 0.35, E.back);
  const field: React.CSSProperties = { border: "2px solid #d5d1c6", borderRadius: 22, padding: "18px 26px", background: "#fff", fontSize: 40, fontWeight: 600, color: C.ink };
  const lab: React.CSSProperties = { fontSize: 28, fontWeight: 600, color: C.muted, marginBottom: 10 };
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top, opacity: p, translate: `0 ${(1 - p) * 90}px`, background: C.paper, borderRadius: 44, padding: "38px 42px 34px", fontFamily: SANS, boxShadow: "0 50px 100px rgba(0,0,0,.5)" }}>
      <div style={{ display: "flex", gap: 24 }}>
        <div style={{ flex: 1.5 }}><div style={lab}>Dates</div><div style={field}>{dates}</div></div>
        <div style={{ flex: 1 }}><div style={lab}>Guests</div><div style={field}>{guests}</div></div>
      </div>
      {note && (
        <div style={{ marginTop: 26 }}>
          <div style={lab}>Arrival time or requests</div>
          <div style={{ ...field, minHeight: 172, fontWeight: 500, lineHeight: 1.28, borderColor: t > type[0] && t < send ? C.gold : "#d5d1c6" }}>
            {note.slice(0, n)}<span style={{ opacity: t < send && Math.floor(t * 2.4) % 2 === 0 ? 1 : 0, color: C.gold }}>|</span>
          </div>
        </div>
      )}
      <div style={{ marginTop: 28, height: 104, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", gap: 18, background: sent > 0.5 ? C.ok : C.ink, color: C.paper, fontWeight: 700, fontSize: 42, scale: String(1 - press * 0.05 + (sent > 0 ? (1 - Math.abs(sent - 1)) * 0 : 0)) }}>
        {sent > 0.5 ? "Request sent" : "Request to book"}
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke={C.paper} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{sent > 0.5 ? <path d="M8 21l8 8 16-17" /> : <path d="M7 20h26M23 9l11 11-11 11" />}</svg>
      </div>
      <div style={{ marginTop: 20, display: "flex", justifyContent: "space-between", fontSize: 28, color: C.muted, fontWeight: 500 }}><span>Nothing is charged now.</span><span>Illustrative</span></div>
    </div>
  );
};

/** ₦0 until the host says yes. `yes` = when "yes" is spoken. */
export const ZeroNow: React.FC<{ top?: number; show: number; yes: number; tone?: string }> = ({ top = 560, show, yes, tone = C.paper }) => {
  const t = useSec();
  const p = seg(t, show, 0.5, E.back), y = seg(t, yes - 0.05, 0.4, E.back);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center" }}>
      <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: 430, lineHeight: 1, letterSpacing: "-0.05em", color: tone, scale: String(0.8 + 0.2 * p), opacity: p > 0 ? 1 : 0 }}>₦0</div>
      <div style={{ marginTop: 26, display: "inline-flex", alignItems: "center", gap: 22, borderRadius: 999, padding: "24px 46px", fontFamily: SANS, fontWeight: 700, fontSize: 50, background: y > 0 ? C.gold2 : "rgba(255,255,255,.12)", color: y > 0 ? C.ink : tone, border: `3px solid ${y > 0 ? C.gold2 : "rgba(255,255,255,.35)"}`, scale: String(1 + 0.08 * Math.sin(Math.PI * clamp((t - yes) / 0.4))), opacity: seg(t, show + 0.15, 0.4) }}>
        {y > 0 ? "The host says yes" : "until the host says yes"}
        {y > 0 && <svg width="46" height="46" viewBox="0 0 44 44"><circle cx="22" cy="22" r="22" fill={C.ink} /><path d="M12 23 L19 30 L32 15" fill="none" stroke={C.gold2} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </div>
    </div>
  );
};

/** Closing block: the series line, the film's last line, and where to go. */
export const Close: React.FC<{ rows: [string, number][]; url: number; top?: number; size?: number }> = ({ rows, url, top = 200, size = 124 }) => {
  const t = useSec();
  const r = (a: number) => { const p = seg(t, a, 0.55); return { opacity: p, translate: `0 ${(1 - p) * 30}px` }; };
  const u = seg(t, url - 0.05, 0.5, E.back);
  return (
    <>
      <Title rows={rows} top={top} size={size} />
      <div style={{ position: "absolute", left: 70, top: 1262, scale: String(0.75 + 0.25 * u), transformOrigin: "left center", opacity: u > 0 ? 1 : 0, background: `linear-gradient(180deg,#F8DE93,${C.gold2})`, color: C.ink, borderRadius: 999, fontFamily: SANS, fontWeight: 800, fontSize: 82, letterSpacing: "-0.02em", padding: "26px 62px 32px", boxShadow: "0 24px 60px rgba(212,178,104,.45)" }}>hamlet.rest</div>
      <div style={{ position: "absolute", left: 74, top: 1452, fontFamily: SANS, fontWeight: 600, fontSize: 46, color: C.paper, ...r(url + 0.35) }}>Find what you need.</div>
      <div style={{ position: "absolute", left: 70, top: 1556, display: "flex", alignItems: "center", gap: 20, ...r(url + 0.55) }}>
        <Mark stem={C.paper} bar={C.gold2} size={70} /><span style={{ fontFamily: SERIF, fontSize: 58, fontWeight: 480, letterSpacing: ".02em", color: C.paper }}>HAMLET.</span>
      </div>
    </>
  );
};

/** Small print, below the captions. */
export const Fine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: "absolute", left: 60, right: 60, top: 1798, textAlign: "center" }}><span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 24, color: "rgba(244,243,239,.85)", background: "rgba(9,21,40,.5)", borderRadius: 999, padding: "6px 18px" }}>{children}</span></div>
);
