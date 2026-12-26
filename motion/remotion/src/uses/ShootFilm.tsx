import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Close, Fine, Person, RequestCard, Room, Shade, Title, ZeroNow, at, inBeat, lerp, total } from "./kit";

/* 1 · Shoot: the whole film is seen through her phone camera. Same creator, same light on her face; only the set changes. */
const V = "useShoot";
const RED = "#ff4b3e";

const SETS: { from: number; src: string; pos: string; blur: number; filter: string; tag: string }[] = [
  { from: 0, src: "uses/messy-room.jpg", pos: "50% 50%", blur: 3, filter: "brightness(.92)", tag: "Take 17" },
  { from: at(V, 2, "set"), src: "hero-sample-living.jpg", pos: "72% 50%", blur: 6, filter: "brightness(1.06)", tag: "Take 1" },
  { from: at(V, 3, "kitchen") - 0.1, src: "hero-sample-kitchen.jpg", pos: "40% 50%", blur: 5, filter: "brightness(1.05)", tag: "Take 2" },
  { from: at(V, 3, "clean") - 0.1, src: "dining-1.jpg", pos: "30% 20%", blur: 4, filter: "brightness(1.02) saturate(.95)", tag: "Take 3" },
  { from: at(V, 4), src: "hero-sample-lounge.jpg", pos: "36% 50%", blur: 6, filter: "brightness(1.12)", tag: "Take 4" },
];
const setAt = (t: number) => SETS.reduce((k, s, i) => (t >= s.from ? i : k), 0);

const Laundry: React.FC<{ p: number; t: number }> = ({ p, t }) => {
  const sway = (k: number) => Math.sin(t * 2.2 + k) * 4;
  const y = lerp(-900, 0, p);
  const item = (x: number, k: number, d: string, fill: string) => <g transform={`translate(${x} ${330 + Math.sin(((x + 60) / 1200) * Math.PI) * 60}) rotate(${sway(k)})`}><path d={d} fill={fill} /><rect x="-34" y="-12" width="9" height="30" rx="3" fill="#e8dcc0" /><rect x="26" y="-12" width="9" height="30" rx="3" fill="#e8dcc0" /></g>;
  return (
    <svg width="1080" height="1000" viewBox="0 0 1080 1000" style={{ position: "absolute", top: y, left: 0, filter: "blur(1.5px) drop-shadow(0 16px 18px rgba(0,0,0,.35))" }}>
      <path d="M-20 320 Q540 450 1100 320" stroke="#d9d3c4" strokeWidth="6" fill="none" />
      {item(130, 0, "M-60 0 L-24 0 Q0 22 24 0 L60 0 L112 56 L78 92 L58 72 L58 210 L-58 210 L-58 72 L-78 92 L-112 56Z", "#c2584a")}
      {item(330, 1.4, "M-56 0 L56 0 L66 250 L14 250 L0 80 L-14 250 L-66 250Z", "#35507e")}
      {item(800, 2.6, "M-80 0 L80 0 L80 190 L-80 190Z", "#e2c27a")}
      {item(980, 3.5, "M-52 0 L-20 0 Q0 18 20 0 L52 0 L92 48 L64 78 L48 62 L48 180 L-48 180 L-48 62 L-64 78 L-92 48Z", "#4d8a6a")}
    </svg>
  );
};

/** Somebody's uncle: fila, agbada, newspaper, no hurry at all. */
const Uncle: React.FC<{ p: number }> = ({ p }) => {
  const x = lerp(-420, 1180, p), bob = Math.abs(Math.sin(p * 26)) * -14, leg = Math.sin(p * 26) * 24;
  return (
    <svg width="460" height="1300" viewBox="0 0 460 1300" style={{ position: "absolute", left: x, top: 560 + bob, filter: "blur(2px)" }}>
      <g transform={`rotate(${leg} 200 860)`}><rect x="170" y="850" width="62" height="380" rx="26" fill="#1a2233" /></g>
      <g transform={`rotate(${-leg} 250 860)`}><rect x="226" y="850" width="62" height="380" rx="26" fill="#232d42" /></g>
      <path d="M230 210 C120 230 70 420 44 900 Q230 960 420 900 C396 420 340 230 230 210Z" fill="#dfe6f2" />
      <path d="M230 230 L230 640" stroke="#b9c4d8" strokeWidth="6" /><path d="M150 330 Q230 380 310 330" stroke="#c9a24a" strokeWidth="10" fill="none" />
      <circle cx="236" cy="130" r="78" fill="#5b3a29" /><path d="M160 108 Q168 26 250 22 Q322 30 314 104 Q240 82 160 108Z" fill="#7a2f3a" />
      <rect x="300" y="470" width="150" height="196" rx="6" fill="#f1ede2" transform="rotate(-8 370 560)" /><path d="M318 510h110M318 540h110M318 570h70" stroke="#8a8778" strokeWidth="7" transform="rotate(-8 370 560)" />
    </svg>
  );
};

/** Hand-drawn red circle with a note. */
const Circle: React.FC<{ cx: number; cy: number; rx: number; ry: number; p: number; o: number }> = ({ cx, cy, rx, ry, p, o }) => (
  <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: o }}>
    <path d={`M${cx - rx} ${cy} C${cx - rx} ${cy - ry * 1.3} ${cx + rx * 1.05} ${cy - ry * 1.25} ${cx + rx} ${cy} C${cx + rx} ${cy + ry * 1.3} ${cx - rx * 1.1} ${cy + ry * 1.2} ${cx - rx * 0.96} ${cy - ry * 0.18}`} fill="none" stroke={RED} strokeWidth="11" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
  </svg>
);

const Viewfinder: React.FC = () => {
  const t = useSec();
  const k = setAt(t), S = SETS[k], ok = k > 0;
  const gen = seg(t, at(V, 1, "generator"), 0.2) * (1 - seg(t, at(V, 1, "laundry"), 0.4));
  const quiet = ok ? 0.45 : 1;
  const br = (style: React.CSSProperties) => <div style={{ position: "absolute", width: 74, height: 74, borderColor: "rgba(255,255,255,.9)", borderStyle: "solid", borderWidth: 0, ...style }} />;
  const hide = seg(t, at(V, 5) - 0.1, 0.3);
  const tc = `00:${String(Math.floor(t)).padStart(2, "0")}:${String(Math.floor((t % 1) * 30)).padStart(2, "0")}`;
  return (
    <AbsoluteFill style={{ opacity: 1 - hide }}>
      {[1, 2].map((i) => <React.Fragment key={i}><div style={{ position: "absolute", left: 360 * i, top: 150, bottom: 380, width: 2, background: "rgba(255,255,255,.13)" }} /><div style={{ position: "absolute", top: 150 + 463 * i, left: 40, right: 40, height: 2, background: "rgba(255,255,255,.13)" }} /></React.Fragment>)}
      {br({ left: 40, top: 150, borderTopWidth: 7, borderLeftWidth: 7 })}{br({ right: 40, top: 150, borderTopWidth: 7, borderRightWidth: 7 })}
      {br({ left: 40, top: 1466, borderBottomWidth: 7, borderLeftWidth: 7 })}{br({ right: 40, top: 1466, borderBottomWidth: 7, borderRightWidth: 7 })}
      <div style={{ position: "absolute", left: 56, top: 62, display: "flex", alignItems: "center", gap: 18, fontFamily: SANS, fontWeight: 700, fontSize: 36, color: "#fff", fontVariantNumeric: "tabular-nums", textShadow: "0 2px 12px rgba(0,0,0,.6)" }}>
        <div style={{ width: 26, height: 26, borderRadius: 13, background: RED, opacity: Math.floor(t * 1.6) % 2 === 0 ? 1 : 0.25 }} />{tc}
      </div>
      <div style={{ position: "absolute", left: 76, top: 1420, fontFamily: SANS, fontWeight: 800, fontSize: 40, color: ok ? C.ink : "#fff", background: ok ? C.gold2 : RED, borderRadius: 14, padding: "8px 24px", rotate: "-2deg" }}>{S.tag}</div>
      <div style={{ position: "absolute", right: 80, top: 1416, height: 74, display: "flex", alignItems: "center", gap: 7 }}>
        {[...Array(14)].map((_, i) => {
          const h = 10 + (Math.abs(Math.sin(t * (7 + (i % 5) * 2.3) + i * 1.7)) * 26 + 6) * quiet + gen * (30 + 26 * Math.abs(Math.sin(t * 40 + i)));
          return <div key={i} style={{ width: 9, height: Math.min(h, 74), borderRadius: 5, background: gen > 0.2 ? RED : "#fff" }} />;
        })}
      </div>
    </AbsoluteFill>
  );
};

const World: React.FC = () => {
  const t = useSec();
  const k = setAt(t), S = SETS[k];
  const next = SETS[k + 1]?.from ?? at(V, 5), p = clamp((t - S.from) / Math.max(1, next - S.from));
  const flash = 1 - seg(t, S.from, 0.28, E.soft);
  const black = seg(t, at(V, 2), 0.06) * (t < at(V, 2, "set") ? 1 : 0);
  const g = seg(t, at(V, 1, "generator"), 0.15) * (1 - seg(t, at(V, 1, "laundry") - 0.1, 0.3));
  const shake = g * Math.sin(t * 90) * 7;
  // the cutout reaches the frame's left and bottom edges, so it may only grow, sink or slide left
  const ps = [{ s: 1.02, x: 0, y: 120 }, { s: 1.02, x: 0, y: 120 }, { s: 1.0, x: -4, y: 150 }, { s: 1.12, x: 0, y: 190 }, { s: 1.02, x: 0, y: 120 }][k];
  const uncle = clamp((t - at(V, 1, "somebody") - 0.35) / 2.3);
  const out = seg(t, at(V, 5) - 0.12, 0.35);
  return (
    <AbsoluteFill style={{ background: "#05080f" }}>
      <AbsoluteFill style={{ translate: `${shake}px ${shake * 0.6}px`, filter: out > 0 ? `blur(${out * 14}px) brightness(${1 - out * 0.55})` : undefined }}>
        <Room key={k} src={S.src} p={p} pos={S.pos} blur={S.blur} filter={S.filter} zoom={[1.08, 1.17]} />
        {k === 0 && <Laundry p={seg(t, at(V, 1, "laundry") - 0.1, 0.55, E.back)} t={t} />}
        {k === 0 && uncle > 0 && uncle < 1 && <Uncle p={uncle} />}
        <Person n={39} x={ps.x} y={ps.y} s={ps.s * lerp(1, 1.035, p)} filter={k === 0 ? "brightness(.86) saturate(.9)" : "brightness(1.04)"} />
      </AbsoluteFill>
      {k > 0 && flash > 0 && <AbsoluteFill style={{ background: "#fff", opacity: flash * 0.9 }} />}
      {black > 0 && <AbsoluteFill style={{ background: "#05080f", opacity: black }} />}
    </AbsoluteFill>
  );
};

export const ShootFilm: React.FC = () => {
  const L = lines(V);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); return (<>
    <Shade top={0.75} bottom={0} />
    <Title rows={[["Your content is *good.*", w("content") - 0.15]]} top={185} size={92} out={w("background") - 0.1} />
    <Title rows={[["Your background", w("background") - 0.08], ["is *fighting it.*", w("fighting") - 0.08]]} top={185} size={104} gold={RED} />
    <Circle cx={880} cy={1130} rx={170} ry={210} p={seg(t, w("fighting"), 0.5)} o={1} />
  </>); };
  const B1 = () => { const w = inBeat(V, 1); return (<>
    <Shade top={0.7} bottom={0} />
    <Title rows={[["The *generator.*", w("generator") - 0.05]]} top={185} size={112} gold={RED} out={w("laundry") - 0.12} />
    <Title rows={[["The *laundry.*", w("laundry") - 0.05]]} top={185} size={112} gold={RED} out={w("somebody") - 0.12} />
    <Title rows={[["Somebody's *uncle.*", w("somebody") - 0.05]]} top={185} size={112} gold={RED} />
  </>); };
  const B2 = () => { const w = inBeat(V, 2); const t = useSec(); const s = w("set"); return t < s
    ? <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 190, letterSpacing: "-0.04em", color: C.paper }}>So get a</AbsoluteFill>
    : <><Shade top={0.55} bottom={0} /><div style={{ position: "absolute", left: 0, right: 0, top: 190, textAlign: "center", fontFamily: SERIF, fontSize: 330, letterSpacing: "-0.05em", lineHeight: 1, color: C.gold2, scale: String(1.25 - 0.25 * seg(t, s, 0.35, E.out)) }}>set.</div></>; };
  const B3 = () => { const w = inBeat(V, 3); return (<>
    <Shade top={0.7} bottom={0} />
    <Title rows={[["Morning light", 0.08], ["for the *intro.*", w("intro") - 0.12]]} top={180} size={104} out={w("kitchen") - 0.22} />
    <Title rows={[["A kitchen", w("kitchen") - 0.08], ["for the *recipe.*", w("recipe") - 0.12]]} top={180} size={104} out={w("clean") - 0.22} />
    <Title rows={[["A clean wall", w("clean") - 0.08], ["for the *voiceover.*", w("voiceover") - 0.12]]} top={180} size={104} />
  </>); };
  const B4 = () => { const w = inBeat(V, 4); return (<><Shade top={0.6} bottom={0.5} /><Title rows={[["Find *yours.*", 0.05]]} top={185} size={140} /><UrlCallout at={w("hamlet")} top={1230} /></>); };
  const B5 = () => { const w = inBeat(V, 5); const t = useSec(); const slide = seg(t, w("then") - 0.05, 0.45, E.inOut); return (<>
    <Title rows={[["Check the", 0.08], ["*house rules.*", w("house") - 0.05]]} top={210} size={128} out={w("then") - 0.05} />
    <Title rows={[["Tell the host", w("tell") - 0.05], ["*it's a shoot.*", w("shoot") - 0.15]]} top={210} size={128} />
    <div style={{ position: "absolute", left: 70, right: 70, top: 640, translate: `${-slide * 1200}px 0`, background: C.paper, borderRadius: 44, padding: "44px 48px", fontFamily: SANS, color: C.ink, opacity: seg(t, 0.25, 0.4), boxShadow: "0 50px 100px rgba(0,0,0,.5)" }}>
      <div style={{ fontSize: 34, fontWeight: 700, color: C.muted, marginBottom: 20 }}>House rules</div>
      {["Valid ID at check-in", "Guests within the stated capacity", "No parties or events"].map((r, i) => <div key={r} style={{ fontSize: 46, fontWeight: 600, padding: "24px 0", borderTop: `2px solid ${C.line}`, opacity: 0.3 + 0.7 * seg(t, 0.4 + i * 0.16, 0.3) }}>{r}</div>)}
      <div style={{ fontSize: 28, color: C.muted, marginTop: 10 }}>Each home can set its own. Read them on the listing.</div>
    </div>
    <RequestCard top={560} show={w("then")} dates="Fri 9 – Sat 10" guests="2 guests" note="Hi! It's a small content shoot. Two of us, one camera, no crowd. Is that okay?" type={[w("tell"), w("request") - 0.1]} send={w("request") + 0.35} />
  </>); };
  const B6 = () => { const w = inBeat(V, 6); return <ZeroNow show={w("nothing") - 0.1} yes={w("yes")} />; };
  const B7 = () => { const w = inBeat(V, 7); const t = useSec(); const d = total(V) - at(V, 7); return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Room src="hero-sample-living.jpg" pos="72% 50%" p={clamp(t / d)} blur={4} filter="brightness(.82)" /><Person n={39} y={225} s={lerp(1.02, 1.06, clamp(t / d))} /><Shade top={0.85} bottom={0.9} />
      <Close rows={[["Find what you need.", 0.08], ["Then *shoot*", w("shoot") - 0.1], ["*what you want.*", w("want") - 0.45]]} url={w("hamlet")} size={112} />
    </AbsoluteFill>); };
  const sfx: Sfx[] = [
    { at: at(V, 0, "fighting"), name: "impact", vol: 0.25 }, { at: at(V, 1, "generator"), name: "buzz", vol: 0.5 }, { at: at(V, 1, "generator") + 0.45, name: "buzz", vol: 0.4 },
    { at: at(V, 1, "laundry"), name: "whoosh", vol: 0.3 }, { at: at(V, 2) + 0.02, name: "thud", vol: 0.35 }, /* both sit after the word: over it, "set" is misheard */ { at: at(V, 2, "set") + 0.42, name: "impact", vol: 0.22 }, { at: at(V, 2, "set") + 0.45, name: "chime", vol: 0.3 },
    { at: at(V, 3, "kitchen") - 0.1, name: "tap", vol: 0.55 }, { at: at(V, 3, "clean") - 0.1, name: "tap", vol: 0.55 }, { at: at(V, 4, "hamlet"), name: "pop", vol: 0.4 },
    { at: at(V, 5, "tell"), name: "typewriter", vol: 0.3 }, { at: at(V, 5, "request") + 0.35, name: "tap", vol: 0.5 }, { at: at(V, 5, "request") + 0.5, name: "notify", vol: 0.35 },
    { at: at(V, 6, "yes"), name: "ding", vol: 0.4 }, { at: at(V, 7, "hamlet"), name: "chime", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: "#05080f" }}>
      <World /><Viewfinder />
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />, <B7 />]}</Beats>
      <UrlBug />
      <Captions vid={V} until={L[7].start - 0.12} skip={[2]} />
      <Fine>Illustrative scenes. AI-generated person.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
