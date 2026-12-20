import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { lines, useSec } from "../kit/kit";

/** Scene time (seconds since the beat began) of word k of line i. */
export const wt = (vid: string, i: number, k: number) => (lines(vid)[i].words?.[k]?.s ?? 0) + 0.12;
/** Length of beat i in seconds. */
export const beatLen = (vid: string, i: number, total: number) => {
  const L = lines(vid);
  return (i + 1 < L.length ? L[i + 1].start - 0.12 : total) - (i === 0 ? 0 : L[i].start - 0.12);
};

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * A photographic shot with real depth: a clean background plate and the people cut out in front,
 * moving at different speeds (parallax). `behind` sits between the plate and the people.
 */
export const Shot: React.FC<{
  n: number; dur: number; fg?: [number, number]; bg?: [number, number]; origin?: string; drift?: [number, number];
  dim?: number; shade?: "top" | "bottom" | "both" | "none"; behind?: React.ReactNode; children?: React.ReactNode; flash?: number;
}> = ({ n, dur, fg = [1.0, 1.07], bg = [1.0, 1.03], origin = "50% 40%", drift = [0, -14], dim = 0.1, shade = "both", behind, children, flash = 0.35 }) => {
  const t = useSec();
  const p = seg(t, 0, Math.max(dur, 0.5), E.soft);
  const sx = Math.sin(t * 1.7) * 3 + Math.sin(t * 0.8 + 1) * 2, sy = Math.sin(t * 1.3 + 2) * 3, rot = Math.sin(t * 0.9) * 0.18;
  const breathe = 1 + Math.sin(t * 2.1) * 0.0035;
  const leak = (t * 140) % 1500 - 200;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: C.deep }}>
      <AbsoluteFill style={{ translate: `${sx}px ${sy}px`, rotate: `${rot}deg` }}>
        <Img src={staticFile(`img/cast/${n}-bg.jpg`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", scale: String(lerp(bg[0], bg[1], p) * 1.04), transformOrigin: origin, filter: `brightness(${1 - dim}) saturate(1.05)` }} />
        <div style={{ position: "absolute", left: leak - 500, top: -200, width: 900, height: 2400, background: "radial-gradient(closest-side, rgba(255,214,150,.30), rgba(255,214,150,0))", mixBlendMode: "screen", rotate: "18deg" }} />
        {behind}
        <Img src={staticFile(`img/cast/${n}-fg.png`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", scale: String(lerp(fg[0], fg[1], p) * 1.04 * breathe), translate: `${drift[0] * p}px ${drift[1] * p}px`, transformOrigin: origin, filter: "drop-shadow(0 26px 34px rgba(0,0,0,.35))" }} />
      </AbsoluteFill>
      {(shade === "top" || shade === "both") && <AbsoluteFill style={{ background: `linear-gradient(180deg, ${C.deep}e6 0%, ${C.deep}99 18%, ${C.deep}00 42%)` }} />}
      {(shade === "bottom" || shade === "both") && <AbsoluteFill style={{ background: `linear-gradient(0deg, ${C.deep}f0 0%, ${C.deep}aa 14%, ${C.deep}00 36%)` }} />}
      {children}
      {flash > 0 && <AbsoluteFill style={{ background: C.paper, opacity: flash * (1 - seg(t, 0, 0.22, E.soft)) }} />}
    </AbsoluteFill>
  );
};

/** Headline with a masked rise per line. Wrap a word in *stars* for gold. lines: [text, appearAtSeconds]. */
export const Head: React.FC<{ rows: [string, number][]; top?: number; size?: number; left?: number; align?: "left" | "center" }> = ({ rows, top = 150, size = 112, left = 70, align = "left" }) => {
  const t = useSec();
  return (
    <div style={{ position: "absolute", left, right: 70, top, textAlign: align }}>
      {rows.map(([txt, at], i) => {
        const p = seg(t, at, 0.55);
        const parts = txt.split(/(\*[^*]+\*)/g).filter(Boolean);
        return (
          <div key={i} style={{ overflow: "hidden", paddingBottom: "0.14em", marginBottom: "-0.14em" }}>
            <div style={{ fontFamily: SERIF, fontWeight: 460, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.03em", color: C.paper, translate: `0 ${(1 - p) * 115}%`, opacity: p > 0 ? 1 : 0, textShadow: "0 4px 30px rgba(0,0,0,.35)" }}>
              {parts.map((s, j) => s.startsWith("*") ? <span key={j} style={{ color: C.gold2 }}>{s.slice(1, -1)}</span> : <span key={j}>{s}</span>)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const Bubble: React.FC<{ text: string; at: number; left?: number; right?: number; top: number; from?: string; me?: boolean; size?: number; maxW?: number }> = ({ text, at, left, right, top, from, me, size = 40, maxW = 620 }) => {
  const t = useSec();
  const p = seg(t, at, 0.38, E.back);
  return (
    <div style={{ position: "absolute", left, right, top, opacity: p > 0 ? 1 : 0, scale: String(0.82 + 0.18 * p), transformOrigin: me ? "right bottom" : "left bottom" }}>
      {from && <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 26, color: "#e3e8f0", marginBottom: 8, marginLeft: 6 }}>{from}</div>}
      <div style={{ maxWidth: maxW, background: me ? C.gold2 : "#fff", color: me ? C.ink : "#1b1b1b", fontFamily: SANS, fontWeight: 500, fontSize: size, lineHeight: 1.22, padding: "22px 30px", borderRadius: me ? "30px 30px 8px 30px" : "30px 30px 30px 8px", boxShadow: "0 18px 40px rgba(0,0,0,.35)" }}>{text}</div>
    </div>
  );
};

export const Glass: React.FC<{ children: React.ReactNode; left?: number; right?: number; top: number; w?: number; at?: number; light?: boolean; pad?: string }> = ({ children, left: leftIn, right, top, w, at = 0, light, pad = "34px 40px" }) => {
  const left = leftIn ?? (right === undefined ? 70 : undefined);
  const t = useSec();
  const p = seg(t, at, 0.5, E.out);
  return (
    <div style={{ position: "absolute", left, right, top, width: w, padding: pad, borderRadius: 40, opacity: p, translate: `0 ${(1 - p) * 50}px`, background: light ? "linear-gradient(140deg,rgba(255,255,255,.95),rgba(255,255,255,.80))" : "linear-gradient(140deg,rgba(9,21,40,.68),rgba(9,21,40,.46))", border: "2px solid rgba(255,255,255,.35)", backdropFilter: "blur(22px)", boxShadow: "0 40px 80px rgba(0,0,0,.35), inset 0 2px 0 rgba(255,255,255,.4)", color: light ? C.ink : C.paper, fontFamily: SANS }}>{children}</div>
  );
};

export const Tick: React.FC<{ p?: number; size?: number }> = ({ p = 1, size = 52 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44" style={{ flex: "none", scale: String(0.6 + 0.4 * p), opacity: p > 0 ? 1 : 0 }}><circle cx="22" cy="22" r="22" fill={C.gold2} /><path d="M12 23 L19 30 L32 15" fill="none" stroke={C.ink} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset={40 * (1 - p)} /></svg>
);

export const TickRow: React.FC<{ text: string; at: number; size?: number }> = ({ text, at, size = 44 }) => {
  const t = useSec();
  const p = seg(t, at, 0.4, E.out);
  return <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: size, fontWeight: 500, marginBottom: 22, opacity: 0.25 + 0.75 * p }}><Tick p={p} /><span>{text}</span></div>;
};

export const Chip: React.FC<{ children: React.ReactNode; at: number; left?: number; right?: number; top: number; gold?: boolean; size?: number }> = ({ children, at, left, right, top, gold, size = 38 }) => {
  const t = useSec();
  const p = seg(t, at, 0.4, E.back);
  return <div style={{ position: "absolute", left, right, top, opacity: p > 0 ? 1 : 0, scale: String(0.8 + 0.2 * p), transformOrigin: "left center", background: gold ? C.gold2 : "rgba(255,255,255,.92)", color: C.ink, fontFamily: SANS, fontWeight: 700, fontSize: size, padding: "14px 28px", borderRadius: 999, boxShadow: "0 14px 30px rgba(0,0,0,.3)" }}>{children}</div>;
};

/** Closing overlay on a photo: headline, gold button, wordmark. */
export const EndOverlay: React.FC<{ head: [string, string]; cta?: string; url?: string; top?: number; size?: number }> = ({ head, cta = "Find your stay", url = "hamlet.rest", top = 150, size = 104 }) => {
  const t = useSec();
  const r = (a: number) => { const p = seg(t, a, 0.6); return { opacity: p, translate: `0 ${(1 - p) * 26}px` }; };
  return (
    <>
      <Head rows={[[head[0], 0.1], [`*${head[1]}*`, 0.35]]} top={top} size={size} />
      <div style={{ position: "absolute", left: 70, top: 1250, display: "flex", alignItems: "center", gap: 28, ...r(0.8) }}>
        <div style={{ background: `linear-gradient(180deg,#F8DE93,${C.gold2})`, color: C.ink, borderRadius: 999, fontFamily: SANS, fontWeight: 700, fontSize: 44, padding: "30px 52px", boxShadow: "0 20px 40px rgba(212,178,104,.4)" }}>{cta}</div>
        <div style={{ fontFamily: SANS, fontSize: 44, fontWeight: 600, color: C.paper }}>{url}</div>
      </div>
      <div style={{ position: "absolute", left: 70, top: 1440, display: "flex", alignItems: "center", gap: 20, ...r(1.1) }}>
        <Mark stem={C.paper} bar={C.gold2} size={72} />
        <span style={{ fontFamily: SERIF, fontSize: 58, fontWeight: 480, letterSpacing: ".02em", color: C.paper }}>HAMLET.</span>
      </div>
    </>
  );
};

export const Tag: React.FC<{ text: string; top: number; left?: number }> = ({ text, top, left = 70 }) => (
  <div style={{ position: "absolute", left, top, fontFamily: SANS, fontWeight: 700, fontSize: 26, letterSpacing: ".08em", textTransform: "uppercase", color: C.ink, background: C.gold2, padding: "8px 18px", borderRadius: 999 }}>{text}</div>
);

export const clamp01 = clamp;

/** Index of the last word in a line that starts with "hamlet" (the spoken URL), as scene time. */
export const wu = (vid: string, i: number) => {
  const ws = lines(vid)[i].words ?? [];
  let idx = 0; ws.forEach((w, j) => { if (w.w.toLowerCase().startsWith("hamlet")) idx = j; });
  return (ws[idx]?.s ?? 0) + 0.12;
};

/** House rule: hamlet.rest is on screen for the whole video. */
export const UrlBug: React.FC = () => {
  const t = useSec();
  const p = seg(t, 0.4, 0.5, E.out);
  return (
    <div style={{ position: "absolute", right: 56, top: 56, opacity: p, display: "flex", alignItems: "center", gap: 12, background: "rgba(9,21,40,.72)", border: "2px solid rgba(212,178,104,.7)", borderRadius: 999, padding: "10px 24px 10px 16px", fontFamily: SANS, fontWeight: 700, fontSize: 32, color: C.paper, backdropFilter: "blur(10px)", zIndex: 50 }}>
      <Mark stem={C.paper} bar={C.gold2} size={34} />hamlet.rest
    </div>
  );
};

/** Big URL moment, timed to the spoken "hamlet dot rest". */
export const UrlCallout: React.FC<{ at: number; top?: number }> = ({ at, top = 1430 }) => {
  const t = useSec();
  const p = seg(t, at - 0.05, 0.45, E.back);
  const glow = 0.5 + 0.5 * Math.sin((t - at) * 6);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", opacity: p > 0 ? 1 : 0, scale: String(0.7 + 0.3 * p) }}>
      <div style={{ background: `linear-gradient(180deg,#F8DE93,${C.gold2})`, color: C.ink, fontFamily: SANS, fontWeight: 800, fontSize: 64, padding: "22px 56px", borderRadius: 999, boxShadow: `0 20px 50px rgba(212,178,104,${0.35 + 0.25 * glow})` }}>hamlet.rest</div>
    </div>
  );
};
