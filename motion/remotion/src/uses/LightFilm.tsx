import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Close, Fine, Grain, Person, RequestCard, Room, Shade, Title, ZeroNow, at, inBeat, lerp, total } from "./kit";

/* 4 · Light: the picture itself loses power. A battery reading runs through the whole film: 19% to 100%. */
const V = "useLight";
const DARK = "#04060b", RED = "#ff5647", GREEN = "#4fce7d";

/** Phone torch: everything outside the beam is black. */
const Torch: React.FC<{ x: number; y: number; r?: number; o?: number }> = ({ x, y, r = 430, o = 0.965 }) => {
  const t = useSec(); const j = Math.sin(t * 5.3) * 8 + Math.sin(t * 2.1) * 14;
  return <AbsoluteFill style={{ background: `radial-gradient(circle ${r}px at ${x + j}px ${y + j * 0.6}px, rgba(255,236,196,.10) 0%, rgba(4,6,11,.12) 38%, rgba(4,6,11,${o * 0.75}) 74%, rgba(4,6,11,${o}) 100%)` }} />;
};

const Battery: React.FC = () => {
  const t = useSec();
  const off = at(V, 0, "taken"), on = at(V, 3, "power"), last = at(V, 7);
  const v = t < at(V, 2) ? 19 : t < on ? 18 : t < last ? lerp(18, 64, clamp((t - on) / (last - on))) : lerp(64, 100, seg(t, last, at(V, 7, "including") - last, E.soft));
  const chg = t >= on, col = chg ? GREEN : RED;
  if (t < off + 0.45) return null;
  const p = seg(t, off + 0.45, 0.35, E.back), beat = chg ? 1 : 0.65 + 0.35 * Math.abs(Math.sin(t * 2.6));
  return (
    <div style={{ position: "absolute", left: 56, top: 50, display: "flex", alignItems: "center", gap: 18, opacity: p > 0 ? 1 : 0, scale: String(0.8 + 0.2 * p), transformOrigin: "left center", zIndex: 40 }}>
      <svg width="124" height="62" viewBox="0 0 124 62"><rect x="3" y="3" width="106" height="56" rx="16" fill="rgba(4,6,11,.5)" stroke="#fff" strokeWidth="5" /><rect x="112" y="20" width="10" height="22" rx="5" fill="#fff" /><rect x="11" y="11" width={90 * (v / 100)} height="40" rx="9" fill={col} opacity={beat} />{chg && <path d="M60 10 L42 34 H56 L50 52 L70 27 H56Z" fill="#fff" />}</svg>
      <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 52, color: "#fff", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{Math.round(v)}%</span>
    </div>
  );
};

const PowerIcon: React.FC<{ k: number }> = ({ k }) => (
  <svg width="96" height="96" viewBox="0 0 96 96" fill="none" stroke={C.ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
    {k === 0 && <><path d="M48 14 V84 M22 84 H74 M24 32 H72 M32 14 H64" /><path d="M24 32 L18 46 M72 32 L78 46" /></>}
    {k === 1 && <><rect x="14" y="26" width="68" height="48" rx="8" /><path d="M26 26 V16 H38 V26 M58 26 V16 H70 V26 M50 36 L38 52 H50 L44 66" /></>}
    {k === 2 && <><rect x="12" y="34" width="72" height="40" rx="8" /><circle cx="36" cy="54" r="11" /><path d="M58 46 H72 M58 58 H72 M24 74 V84 M72 74 V84 M28 34 V22 H56 V34" /></>}
  </svg>
);

export const LightFilm: React.FC = () => {
  const L = lines(V);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); const off = w("taken"); const lit = t < off ? 1 : t < off + 0.09 ? 0.15 : t < off + 0.17 ? 0.7 : 0; const torch = seg(t, off + 0.75, 0.25); return (
    <AbsoluteFill style={{ background: DARK }}>
      <Room src="cast/35-bg.jpg" p={clamp(t / 4)} filter={`brightness(${lerp(0.42, 1, lit)}) saturate(${lerp(0.5, 1.05, lit)})`} /><Person n={35} y={40} s={1.05} filter={`brightness(${lerp(0.5, 1.02, lit)}) saturate(${lerp(0.6, 1, lit)})`} />
      {lit === 0 && <Torch x={lerp(900, 480, torch)} y={lerp(1500, 830, torch)} r={lerp(60, 460, torch)} o={torch > 0 ? 0.975 : 0.985} />}
      {lit > 0 && lit < 1 && <AbsoluteFill style={{ background: `rgba(4,6,11,${0.8 - lit * 0.7})` }} />}
      <Shade top={0.75} bottom={0.6} c="4,6,11" />
      <Title rows={[["They've taken", w("they've")], ["the light.", w("light") - 0.1]]} top={190} size={136} out={w("again") - 0.3} />
      <div style={{ position: "absolute", left: 70, top: 190, fontFamily: SERIF, fontSize: 200, letterSpacing: "-0.04em", color: C.gold2, opacity: seg(t, w("again") - 0.05, 0.12) }}>Again.</div>
      <svg width="420" height="190" viewBox="0 0 420 190" style={{ position: "absolute", left: 640, top: 240, opacity: t > w("again") - 0.02 ? 1 : 0 }}>{[0, 1, 2, 3].map((i) => <path key={i} d={`M${60 + i * 62} 22 l${-8 + i * 4} 146`} stroke="#fff" strokeWidth="13" strokeLinecap="round" opacity=".85" />)}<path d="M22 140 L330 48" stroke={C.gold2} strokeWidth="15" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - seg(t, w("again") + 0.15, 0.25)} /></svg>
    </AbsoluteFill>); };
  const B1 = () => { const w = inBeat(V, 1); const t = useSec(); const d = w("deadline"); const mins = 41 - Math.floor(clamp((t - d) / 1.6) * 2); return (
    <AbsoluteFill style={{ background: DARK }}>
      <Room src="cast/25-bg.jpg" p={clamp(t / 4.4)} filter="brightness(.34) saturate(.45) hue-rotate(-12deg)" /><Person n={25} y={20} s={lerp(1.02, 1.08, clamp(t / 4.4))} filter="brightness(.5) saturate(.6)" />
      <AbsoluteFill style={{ background: "radial-gradient(circle 420px at 690px 1010px, rgba(140,190,255,.42), rgba(140,190,255,.10) 45%, rgba(4,6,11,0) 75%)", mixBlendMode: "screen", opacity: 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7) }} />
      <AbsoluteFill style={{ background: "radial-gradient(circle 1100px at 600px 960px, rgba(4,6,11,0) 30%, rgba(4,6,11,.86) 100%)" }} />
      {t < d - 0.1 && <div style={{ position: "absolute", left: 70, top: 170, fontFamily: SERIF, fontSize: 330, letterSpacing: "-0.05em", lineHeight: 1, color: RED, opacity: seg(t, w("nineteen") - 0.1, 0.15) }}>19%</div>}
      <Title rows={[["Deadline:", d - 0.08], ["*tonight.*", w("tonight") - 0.1]]} top={190} size={150} gold={RED} />
      <div style={{ position: "absolute", left: 70, right: 70, top: 1310, display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(244,243,239,.95)", borderRadius: 34, padding: "26px 40px", fontFamily: SANS, color: C.ink, opacity: seg(t, d, 0.3), translate: `0 ${(1 - seg(t, d, 0.45)) * 60}px` }}><div><div style={{ fontSize: 28, fontWeight: 600, color: C.muted }}>Due 11:59 pm</div><div style={{ fontSize: 46, fontWeight: 700 }}>Proposal, final version</div></div><div style={{ fontSize: 58, fontWeight: 800, color: "#c2362b", fontVariantNumeric: "tabular-nums" }}>{mins} min</div></div>
    </AbsoluteFill>); };
  const B2 = () => { const w = inBeat(V, 2); const t = useSec(); const y = w("you", 1) - 0.1; return t < y ? (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#0a0e18,#11182a)" }}>
      <Title rows={[["You could find", 0.04], ["a *café.*", w("caf") - 0.12]]} top={190} size={130} />
      <svg width="1080" height="1000" viewBox="0 0 1080 1000" style={{ position: "absolute", top: 560, left: 0 }}>
        <rect x="150" y="120" width="780" height="780" rx="16" fill="#1b2438" /><path d="M120 120 H960 L1000 250 H80Z" fill="#5a2430" />{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${206 + i * 168} 120 L${176 + i * 184} 250 h92 L${290 + i * 168} 120Z`} fill="#d9cfb8" opacity=".5" />)}
        {[...Array(13)].map((_, i) => <rect key={i} x="190" y={290 + i * 46} width="700" height="38" rx="5" fill={i % 2 ? "#39455f" : "#33405a"} />)}
        <g transform={`rotate(${Math.sin(t * 3.4) * 7 * Math.exp(-t * 0.3)} 540 330)`} opacity={seg(t, 0.15, 0.2)}><path d="M420 420 L540 330 L660 420" stroke="#d9cfb8" strokeWidth="6" fill="none" /><rect x="350" y="420" width="380" height="170" rx="16" fill="#f4f3ef" /><text x="540" y="532" textAnchor="middle" fontFamily={SANS} fontWeight="800" fontSize="82" fill="#c2362b">Closed</text></g>
      </svg>
    </AbsoluteFill>) : (
    <AbsoluteFill style={{ background: DARK }}>
      <Room src="cast/40-bg.jpg" p={clamp((t - y) / 2.4)} filter="brightness(.55) saturate(.8)" /><Person n={40} y={80} s={1.03} filter="brightness(.82)" /><Shade top={0.88} bottom={0.9} c="4,6,11" />
      <Title rows={[["You could beg", y], ["your *neighbour.*", w("neighbour") - 0.15]]} top={190} size={124} />
      <div style={{ position: "absolute", right: 70, top: 1160, background: C.gold2, color: C.ink, fontFamily: SANS, fontWeight: 600, fontSize: 46, padding: "24px 34px", borderRadius: "34px 34px 8px 34px", scale: String(0.8 + 0.2 * seg(t, y + 0.2, 0.35, E.back)), opacity: t > y + 0.2 ? 1 : 0, transformOrigin: "right bottom" }}>Good evening ma. Can I charge small?</div>
      <div style={{ position: "absolute", left: 70, top: 1300, background: "#fff", color: "#1b1b1b", fontFamily: SANS, fontWeight: 600, fontSize: 46, padding: "24px 34px", borderRadius: "34px 34px 34px 8px", scale: String(0.8 + 0.2 * seg(t, w("neighbour") + 0.05, 0.35, E.back)), opacity: t > w("neighbour") + 0.05 ? 1 : 0, transformOrigin: "left bottom" }}>Again?</div>
    </AbsoluteFill>); };
  const ROOMS: [string, string][] = [["hero-sample-kitchen.jpg", "38% 50%"], ["hero-sample-bedroom.jpg", "46% 50%"], ["hero-sample-lounge.jpg", "36% 50%"], ["hero-sample-living.jpg", "60% 50%"]];
  const B3 = () => { const w = inBeat(V, 3); const t = useSec(); const on = w("power"); const flick = (i: number) => { const s = w("backup") - 0.1 + i * 0.13; return i === 3 ? (t > on ? 1 : 0) : t > s ? (t < s + 0.06 ? 0.4 : t < s + 0.11 ? 0.1 : 1) : 0; }; const full = seg(t, on + 0.08, 0.75, E.inOut); return (
    <AbsoluteFill style={{ background: DARK, isolation: "isolate" }}>
      {ROOMS.map(([src, pos], i) => { const x = i % 2, y = Math.floor(i / 2), o = flick(i); const f = i === 3 ? full : 0; return (
        <div key={src} style={{ position: "absolute", left: lerp(70 + x * 480, 0, f), top: lerp(560 + y * 480, 0, f), width: lerp(460, 1080, f), height: lerp(460, 1920, f), borderRadius: lerp(28, 0, f), overflow: "hidden", zIndex: i === 3 ? 3 : 1, outline: `4px solid rgba(212,178,104,${0.6 * o * (1 - f)})`, boxShadow: `0 0 ${90 * o}px rgba(255,200,110,${0.35 * o})` }}>
          <Room src={src} pos={pos} p={clamp(t / 4)} zoom={[1.02, 1.1]} filter={`brightness(${lerp(0.1, 1.05, o)}) saturate(${lerp(0.3, 1.05, o)})`} /></div>); })}
      <div style={{ position: "absolute", inset: 0, zIndex: 4 }}><Shade top={0.85} bottom={0.6} c="4,6,11" /><Title rows={[["Or spend *one night*", w("spend") - 0.06], ["with *backup power.*", w("backup") - 0.1]]} top={190} size={106} /></div>
    </AbsoluteFill>); };
  const B4 = () => { const w = inBeat(V, 4); const t = useSec(); const row = (k: number, name: string, sub: string, a: number) => { const p = seg(t, a - 0.08, 0.4, E.back); return (
    <div key={name} style={{ display: "flex", alignItems: "center", gap: 34, padding: "30px 0", borderTop: `2px solid ${C.line}`, opacity: p > 0 ? 1 : 0.22 }}><div style={{ width: 136, height: 136, borderRadius: 34, background: p > 0 ? C.gold2 : C.sand, display: "flex", alignItems: "center", justifyContent: "center", scale: String(0.9 + 0.1 * p) }}><PowerIcon k={k} /></div><div><div style={{ fontFamily: SERIF, fontSize: 66, letterSpacing: "-0.02em", lineHeight: 1.05 }}>{name}</div><div style={{ fontSize: 34, fontWeight: 500, color: C.muted, marginTop: 8 }}>{sub}</div></div></div>); }; return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Room src="hero-sample-living.jpg" pos="60% 50%" p={1} zoom={[1.02, 1.1]} filter="brightness(.62)" blur={12 * seg(t, 0, 0.4)} /><Shade top={0.8} bottom={0.8} />
      <Title rows={[["Look under", 0.05], ["*amenities.*", w("amenities") - 0.1]]} top={190} size={130} />
      <div style={{ position: "absolute", left: 70, right: 70, top: 580, background: C.paper, borderRadius: 44, padding: "36px 46px 26px", fontFamily: SANS, color: C.ink, boxShadow: "0 50px 100px rgba(0,0,0,.5)", opacity: seg(t, 0.15, 0.35), translate: `0 ${(1 - seg(t, 0.15, 0.5)) * 80}px` }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, fontWeight: 700, color: C.muted, marginBottom: 18 }}><span>Amenities: power</span><span style={{ fontWeight: 500, fontSize: 28 }}>Illustrative</span></div>
        {row(0, "Estate supply", "Power from the estate, round the clock", w("estate"))}{row(1, "Inverter", "Batteries take over, quietly", w("inverter"))}{row(2, "Generator", "The one you can hear", w("generator"))}
      </div>
    </AbsoluteFill>); };
  const B5 = () => { const w = inBeat(V, 5); return (
    <AbsoluteFill style={{ background: C.deep }}><Room src="hero-sample-living.jpg" pos="60% 50%" p={1} zoom={[1.02, 1.1]} filter="brightness(.55)" blur={12} /><Shade top={0.8} bottom={0.8} />
      <Title rows={[["Not sure? *Ask*", 0.03], ["before you pay.", w("before") - 0.12]]} top={190} size={124} />
      <RequestCard top={580} show={-1} dates="Thu 8 – Fri 9" guests="1 guest" note="I'll be working late. Does the inverter carry the sockets all night?" type={[0.05, w("pay")]} send={w("pay") + 0.35} />
    </AbsoluteFill>); };
  const B6 = () => { const w = inBeat(V, 6); const t = useSec(); return (
    <AbsoluteFill style={{ background: C.deep }}><Room src="hero-sample-lounge.jpg" pos="36% 50%" p={clamp(t / 5)} filter="brightness(.6)" blur={7} /><Shade top={0.6} bottom={0.8} />
      {t < w("nothing") - 0.1 ? <><Title rows={[["Find it at", 0.05]]} top={620} size={160} align="center" /><UrlCallout at={w("hamlet")} top={860} /></> : <ZeroNow top={520} show={w("nothing") - 0.1} yes={w("yes")} />}
    </AbsoluteFill>); };
  const B7 = () => { const w = inBeat(V, 7); const t = useSec(); const d = total(V) - at(V, 7); return (
    <AbsoluteFill><Room src="cast/25-bg.jpg" p={clamp(t / d)} filter="brightness(1.02)" /><Person n={25} s={lerp(1.0, 1.05, clamp(t / d))} y={20} /><Shade top={0.92} bottom={0.96} />
      <Close rows={[["Charge everything.", 0.06], ["Including *yourself.*", w("including") - 0.08]]} url={w("hamlet")} size={114} top={190} /></AbsoluteFill>); };
  const sfx: Sfx[] = [
    { at: at(V, 0, "taken") - 0.02, name: "thud", vol: 0.6 }, { at: at(V, 0, "taken") + 0.75, name: "tap", vol: 0.6 }, { at: at(V, 1, "nineteen"), name: "buzz", vol: 0.35 },
    { at: at(V, 2) + 0.15, name: "land", vol: 0.35 }, { at: at(V, 2, "you", 1) + 0.12, name: "pop", vol: 0.4 }, { at: at(V, 2, "neighbour") + 0.05, name: "pop", vol: 0.4 },
    { at: at(V, 3, "backup") - 0.1, name: "tap", vol: 0.6 }, { at: at(V, 3, "backup") + 0.03, name: "tap", vol: 0.6 }, { at: at(V, 3, "backup") + 0.16, name: "tap", vol: 0.6 }, { at: at(V, 3, "power"), name: "impact", vol: 0.35 }, { at: at(V, 3, "power") + 0.05, name: "chime", vol: 0.35 },
    { at: at(V, 4, "estate"), name: "pop", vol: 0.35 }, { at: at(V, 4, "inverter"), name: "pop", vol: 0.35 }, { at: at(V, 4, "generator"), name: "pop", vol: 0.35 }, { at: at(V, 5) + 0.1, name: "typewriter", vol: 0.3 }, { at: at(V, 5, "pay") + 0.35, name: "notify", vol: 0.35 },
    { at: at(V, 6, "hamlet"), name: "pop", vol: 0.4 }, { at: at(V, 6, "yes"), name: "ding", vol: 0.4 }, { at: at(V, 7, "including"), name: "glass", vol: 0.25 }, { at: at(V, 7, "hamlet"), name: "chime", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: DARK }}>
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />, <B7 />]}</Beats>
      <Grain o={0.06} /><Battery /><UrlBug /><Captions vid={V} until={L[7].start - 0.12} /><Fine>A dramatisation. AI-generated people.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.65} />
    </AbsoluteFill>
  );
};
