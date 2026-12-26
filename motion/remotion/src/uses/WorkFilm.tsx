import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Close, Fine, Person, RequestCard, Room, Shade, Title, ZeroNow, at, inBeat, lerp, total } from "./kit";

/* 5 · Work: an architect's drawing. A hotel scatters the team; one home puts them back together, room by room. */
const V = "useWork";
const BLUE = "#0c2348", LINE = "#a9c4f0", TEAM = [C.gold2, "#e08a74", "#8fd0b0", "#c9b3f5"];

const Paper: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const t = useSec();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 70% at 50% 40%, #143363, ${BLUE} 80%)` }}>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <defs><pattern id="g1" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke={LINE} strokeWidth="1" opacity=".13" /></pattern><pattern id="g2" width="200" height="200" patternUnits="userSpaceOnUse"><path d="M200 0H0V200" fill="none" stroke={LINE} strokeWidth="2" opacity=".16" /></pattern></defs>
        <g transform={`translate(${-(t * 6) % 200} 0)`}><rect width="1480" height="1920" fill="url(#g1)" /><rect width="1480" height="1920" fill="url(#g2)" /></g>
      </svg>{children}
    </AbsoluteFill>
  );
};
/** A pen stroke: draws itself between a and a+d. */
const Pen: React.FC<{ d: string; a: number; dur?: number; w?: number; c?: string; dash?: string }> = ({ d, a, dur = 0.7, w = 6, c = LINE, dash }) => {
  const t = useSec(); const p = seg(t, a, dur, E.inOut);
  return dash ? <path d={d} fill="none" stroke={c} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" opacity={p} /> : <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} opacity={p > 0 ? 1 : 0} />;
};
const Dot: React.FC<{ x: number; y: number; i: number; r?: number; p?: number }> = ({ x, y, i, r = 34, p = 1 }) => <g transform={`translate(${x} ${y}) scale(${p})`}><circle cy={-r * 0.55} r={r * 0.52} fill={TEAM[i]} /><path d={`M${-r} ${r} Q${-r} ${-r * 0.02} 0 ${-r * 0.02} Q${r} ${-r * 0.02} ${r} ${r}Z`} fill={TEAM[i]} /></g>;
const T: React.FC<{ x: number; y: number; s?: number; c?: string; o?: number; children: string; a?: "start" | "middle" }> = ({ x, y, s = 34, c = LINE, o = 1, children, a = "middle" }) => <text x={x} y={y} textAnchor={a} fontFamily={SANS} fontWeight="600" fontSize={s} fill={c} opacity={o}>{children}</text>;

/* The home, in plan: dining top-left, kitchen top-right, living below, two bedrooms at the bottom. viewBox 1000 x 1060 */
const WALLS = "M40 60 H960 V1020 H40Z";
const INNER = "M40 420 H380 M520 420 H960 M600 60 V300 M40 760 H300 M420 760 H640 M760 760 H960 M500 760 V1020";
const Plan: React.FC<{ a?: number; live?: number; people?: [number, number][] }> = ({ a = -5, live = -1, people }) => {
  const t = useSec();
  const room = (k: number, x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} fill={C.gold2} opacity={live === k ? 0.2 : 0} />;
  return (
    <svg width="1000" height="1060" viewBox="0 0 1000 1060">
      <rect x="40" y="60" width="920" height="960" fill={LINE} opacity={0.07 * seg(t, a + 0.5, 0.5)} />
      {room(0, 40, 60, 560, 360)}{room(1, 40, 420, 920, 340)}{room(2, 600, 60, 360, 360)}
      <Pen d={WALLS} a={a} dur={0.75} w={14} c="#fff" /><Pen d={INNER} a={a + 0.4} dur={0.6} w={10} c="#fff" />
      <Pen d="M160 170 H480 V310 H160Z M200 140 v-20 h50 v20 M300 140 v-20 h50 v20 M400 140 v-20 h50 v20 M200 340 v20 h50 v-20 M300 340 v20 h50 v-20 M400 340 v20 h50 v-20" a={a + 0.6} />
      <Pen d="M640 100 H920 V160 H700 V380 H640Z M745 118 a18 18 0 1 0 .1 0 M800 118 a18 18 0 1 0 .1 0 M770 230 a26 26 0 1 0 .1 0 M770 310 a26 26 0 1 0 .1 0" a={a + 0.7} />
      <Pen d="M110 480 H200 V700 H110Z M110 590 H200 M330 520 H640 V600 H330Z M780 470 H920 V710 H780Z M780 590 H920 M400 650 H570" a={a + 0.8} />
      <Pen d="M110 810 H380 V980 H110Z M110 860 H380 M130 822 h100 v28 h-100Z M260 822 h100 v28 h-100Z M600 810 H870 V980 H600Z M600 860 H870 M620 822 h100 v28 h-100Z M750 822 h100 v28 h-100Z" a={a + 0.9} />
      {people?.map(([x, y], i) => <Dot key={i} x={x} y={y} i={i} r={30} />)}
    </svg>
  );
};

export const WorkFilm: React.FC = () => {
  const L = lines(V);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); const lob = w("meeting") - 0.15; const day = (i: number) => { const p = seg(t, w("three") - 0.05 + i * 0.13, 0.35, E.back); return <div key={i} style={{ width: 280, height: 250, borderRadius: 28, background: C.paper, color: C.ink, textAlign: "center", overflow: "hidden", opacity: p > 0 ? 1 : 0, scale: String(0.7 + 0.3 * p), boxShadow: "0 26px 50px rgba(0,0,0,.4)" }}><div style={{ background: C.gold2, fontFamily: SANS, fontWeight: 700, fontSize: 34, padding: "12px 0" }}>{["Mon", "Tue", "Wed"][i]}</div><div style={{ fontFamily: SERIF, fontSize: 132, lineHeight: 1.18, letterSpacing: "-0.04em" }}>{i + 1}</div></div>; }; const up = seg(t, lob, 0.5, E.inOut); return (
    <Paper>
      <Title rows={[["*Four* of you.", w("four") - 0.1]]} top={190} size={130} out={w("you", 1) - 0.1} /><Title rows={[["*Three* days", w("three") - 0.1], ["in Lagos.", w("lagos") - 0.15]]} top={190} size={130} out={lob} /><Title rows={[["And the meeting is", lob + 0.02], ["in a *hotel lobby?*", w("hotel") - 0.12]]} top={185} size={112} gold="#e08a74" />
      <div style={{ position: "absolute", left: 90, right: 90, top: 900, display: "flex", justifyContent: "space-between", opacity: 1 - up }}>{[0, 1, 2].map(day)}</div>
      <svg width="1080" height="1000" viewBox="0 0 1080 1000" style={{ position: "absolute", top: 520, left: 0 }}>
        <g opacity={up}><Pen d="M90 180 H990 V860 H90Z" a={lob} w={10} c="#fff" /><Pen d="M90 700 V560 M90 380 V300" a={lob + 0.2} w={16} c={BLUE} /><Pen d="M700 230 H940 V330 H700Z M150 740 h160 v70 h-160Z M770 740 h160 v70 h-160Z" a={lob + 0.2} /><Pen d="M440 450 h200 v110 h-200Z" a={lob + 0.3} /><T x={820} y={294}>Front desk</T><T x={230} y={786} s={28}>Suitcases</T><T x={850} y={786} s={28}>And more</T></g>
        {[0, 1, 2, 3].map((i) => { const p = seg(t, w("four") - 0.1 + i * 0.1, 0.35, E.back); const x = lerp(210 + i * 220, [400, 480, 600, 690][i], up), y = lerp(230, [510, 410, 410, 510][i], up); return <Dot key={i} x={x} y={y} i={i} r={lerp(82, 40, up)} p={p} />; })}
      </svg>
    </Paper>); };
  const B1 = () => { const w = inBeat(V, 1); const t = useSec(); const loud = t > w("very") - 0.1; const sh = loud ? Math.sin(t * 70) * 5 : 0; const pos: [number, number][] = [[250, 250], [800, 250], [530, 500], [800, 750]]; return (
    <Paper>
      <Title rows={[["Four *rooms.*", 0.02]]} top={190} size={130} gold="#e08a74" out={w("three") - 0.08} /><Title rows={[["Three *floors.*", w("three") - 0.04]]} top={190} size={130} gold="#e08a74" out={w("one") - 0.08} /><Title rows={[["One very *loud*", w("one") - 0.04], ["*playlist.*", w("playlist") - 0.12]]} top={190} size={126} gold="#e08a74" />
      <svg width="1080" height="1000" viewBox="0 0 1080 1000" style={{ position: "absolute", top: 510, left: sh }}>
        <Pen d="M110 90 H970 V920 H110Z" a={-1} w={12} c="#fff" />{[0, 1, 2].map((f) => <g key={f}><Pen d={`M110 ${340 + f * 250} H970`} a={w("three") - 0.15 + f * 0.12} dur={0.3} w={10} c="#fff" /><T x={164} y={136 + f * 250} s={30} o={seg(t, w("three") + f * 0.12, 0.2)}>{["3rd", "2nd", "1st"][f]}</T>{[0, 1, 2].map((r) => <rect key={r} x={180 + r * 275} y={160 + f * 250} width="150" height="150" rx="8" fill="none" stroke={LINE} strokeWidth="4" opacity=".6" />)}</g>)}
        {pos.map(([x, y], i) => <Dot key={i} x={x + [5, 5, 0, 5][i]} y={y} i={i} r={42} />)}
        {loud && [0, 1, 2, 3].map((i) => { const k = (t * 1.6 + i / 4) % 1; return <circle key={i} cx="255" cy="760" r={60 + k * 520} fill="none" stroke="#e08a74" strokeWidth="9" opacity={(1 - k) * 0.8} />; })}
        <g opacity={loud ? 1 : 0} transform={`translate(255 760) scale(${1 + 0.12 * Math.abs(Math.sin(t * 9))})`}><rect x="-46" y="-66" width="92" height="132" rx="12" fill="#e08a74" /><circle cy="22" r="28" fill={BLUE} /><circle cy="-34" r="14" fill={BLUE} /></g>
      </svg>
    </Paper>); };
  const B2 = () => { const w = inBeat(V, 2); return (
    <Paper><Title rows={[["Take a *whole*", 0.02], ["*home* instead.", w("home") - 0.12]]} top={190} size={134} /><div style={{ position: "absolute", left: 40, top: 520 }}><Plan a={0.05} people={[[250, 660], [440, 560], [560, 680], [850, 640]]} /></div></Paper>); };
  const TAGS = [{ from: "Dining table", to: "Boardroom", a: "dining", b: "boardroom", src: "dining-1.jpg", pos: "50% 60%" }, { from: "Sofa", to: "Breakout", a: "sofa", b: "breakout", src: "hero-sample-living.jpg", pos: "18% 50%" }, { from: "Kitchen", to: "Real ideas", a: "kitchen", b: "real", src: "hero-sample-kitchen.jpg", pos: "36% 50%" }];
  const CAMS = [{ x: 320, y: 240 }, { x: 400, y: 590 }, { x: 760, y: 240 }];
  const SEATS: [number, number][][] = [[[225, 130], [325, 130], [425, 130], [325, 370]], [[155, 540], [155, 660], [850, 540], [850, 660]], [[830, 240], [830, 330], [880, 290], [720, 420]]];
  const B3 = () => { const w = inBeat(V, 3); const t = useSec(); const k = t < w("sofa") - 0.2 ? 0 : t < w("kitchen") - 0.2 ? 1 : 2; const from = k === 0 ? 0 : w(TAGS[k].a) - 0.2; const m = seg(t, from, 0.55, E.inOut), prev = k === 0 ? { x: 500, y: 540 } : CAMS[k - 1]; const z = 1.55, cx = lerp(prev.x, CAMS[k].x, m), cy = lerp(prev.y, CAMS[k].y, m), s = k === 0 ? lerp(1, z, m) : z; const g = TAGS[k], done = seg(t, w(g.b) - 0.1, 0.35), ph = seg(t, w(g.b) - 0.2, 0.5, E.inOut); const seats = SEATS[k].map(([x, y], i) => { const o = k === 0 ? ([[250, 660], [440, 560], [560, 680], [850, 640]] as [number, number][])[i] : SEATS[k - 1][i]; return [lerp(o[0], x, m), lerp(o[1], y, m)] as [number, number]; }); return (
    <Paper>
      <div style={{ position: "absolute", left: 0, top: 480, width: 1080, height: 1060, overflow: "hidden" }}><div style={{ position: "absolute", left: 540 - cx * s, top: 330 - cy * s, scale: String(s), transformOrigin: "0 0" }}><Plan live={k} people={seats} /></div></div>
      <div key={k} style={{ position: "absolute", left: 70, right: 70, top: 1010, height: 500, borderRadius: 34, overflow: "hidden", border: `6px solid ${C.paper}`, clipPath: `inset(0 ${(1 - ph) * 100}% 0 0 round 34px)`, boxShadow: "0 30px 60px rgba(0,0,0,.4)" }}><Room src={g.src} pos={g.pos} p={clamp((t - from) / 2.4)} zoom={[1.02, 1.12]} /></div>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${BLUE} 0%, rgba(12,35,72,.96) 22%, rgba(12,35,72,0) 34%)` }} />
      <div style={{ position: "absolute", left: 70, top: 180, fontFamily: SERIF, letterSpacing: "-0.03em", lineHeight: 1.06 }}>
        <span style={{ position: "relative", display: "inline-block", fontSize: 92, color: `rgba(244,243,239,${1 - done * 0.55})`, opacity: seg(t, from + 0.1, 0.25) }}>{g.from}<span style={{ position: "absolute", left: "-3%", top: "57%", height: 9, width: `${106 * done}%`, background: C.gold2, borderRadius: 5 }} /></span>
        <div style={{ fontSize: 158, color: C.gold2, opacity: done, translate: `0 ${(1 - done) * 34}px` }}>{g.to}</div>
      </div>
    </Paper>); };
  const B4 = () => { const w = inBeat(V, 4); const t = useSec(); const e = w("eat") - 0.1, s = w("everyone") - 0.1; if (t < e) return (
    <AbsoluteFill><Room src="penthouse.jpg" pos="50% 50%" p={clamp(t / 1.6)} filter="brightness(.95)" /><Shade top={0.85} bottom={0.8} /><Title rows={[["Work *all day.*", 0.04]]} top={190} size={134} /></AbsoluteFill>); if (t < s) return (
    <AbsoluteFill><Room src="cast/28-bg.jpg" p={clamp((t - e) / 1.6)} /><Person n={28} s={lerp(1.0, 1.05, clamp((t - e) / 1.6))} /><Shade top={0.85} bottom={0.8} /><Title rows={[["Eat *together.*", e]]} top={190} size={134} /></AbsoluteFill>); return (
    <Paper><Title rows={[["Everyone sleeps", s], ["under *one roof.*", w("one") - 0.15]]} top={190} size={120} />
      <svg width="1080" height="1000" viewBox="0 0 1080 1000" style={{ position: "absolute", top: 510, left: 0 }}><Pen d="M80 420 L540 90 L1000 420" a={w("one") - 0.25} dur={0.6} w={18} c={C.gold2} /><Pen d="M150 390 V900 H930 V390 M150 645 H930 M540 390 V900" a={s} dur={0.5} w={10} c="#fff" />
        {[0, 1, 2, 3].map((i) => { const x = 205 + (i % 2) * 390, y = 470 + Math.floor(i / 2) * 250; return <g key={i} opacity={seg(t, s + 0.2 + i * 0.08, 0.25)}><rect x={x} y={y + 50} width="270" height="80" rx="14" fill="none" stroke={LINE} strokeWidth="6" /><rect x={x + 82} y={y + 40} width="188" height="70" rx="22" fill={TEAM[i]} opacity=".85" /><circle cx={x + 48} cy={y + 46} r="27" fill={TEAM[i]} />{[0, 1].map((k) => { const q = (t * 0.6 + k / 2 + i * 0.2) % 1; return <text key={k} x={x + 70 + q * 40} y={y + 10 - q * 60} fontFamily={SERIF} fontSize={26 + q * 24} fill="#fff" opacity={1 - q}>z</text>; })}</g>; })}
      </svg></Paper>); };
  const B5 = () => { const w = inBeat(V, 5); const t = useSec(); const row = (label: string, val: string, a: number) => { const p = seg(t, a - 0.05, 0.35, E.back); return <div key={label} style={{ display: "flex", alignItems: "center", gap: 28, padding: "32px 0", borderTop: `2px solid ${C.line}` }}><svg width="66" height="66" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill={p > 0 ? C.ok : "none"} stroke={p > 0 ? C.ok : C.muted} strokeWidth="3" /><path d="M12 23 L19 30 L32 15" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset={40 * (1 - clamp(p))} /></svg><span style={{ flex: 1, fontSize: 52, fontWeight: 600 }}>{label}</span><span style={{ fontSize: 40, fontWeight: 600, color: C.muted, opacity: clamp(p) }}>{val}</span></div>; }; return (
    <Paper><Title rows={[["Before you ask,", 0.04], ["*check.*", w("check") - 0.1]]} top={190} size={132} />
      <div style={{ position: "absolute", left: 70, right: 70, top: 560, background: C.paper, borderRadius: 44, overflow: "hidden", fontFamily: SANS, color: C.ink, boxShadow: "0 50px 100px rgba(0,0,0,.45)", opacity: seg(t, 0.15, 0.3), translate: `0 ${(1 - seg(t, 0.15, 0.5)) * 80}px` }}>
        <div style={{ position: "relative", height: 330 }}><Room src="hero-sample-lounge.jpg" pos="50% 60%" p={clamp(t / 4)} /></div>
        <div style={{ padding: "30px 48px 26px" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 20 }}><span style={{ fontFamily: SERIF, fontSize: 60, letterSpacing: "-0.02em" }}>A home in Lagos</span><span style={{ fontSize: 28, color: C.muted, fontWeight: 500 }}>Illustrative</span></div>{row("Wi-Fi", "Listed", w("wifi"))}{row("Backup power", "Inverter", w("power"))}{row("Guest limit", "Up to 4", w("guest"))}</div>
      </div></Paper>); };
  const B6 = () => { const w = inBeat(V, 6); const t = useSec(); const c = w("you") - 0.12; return (
    <Paper>{t < c ? <><Title rows={[["Then send", 0.04], ["*one request.*", w("one") - 0.12]]} top={190} size={134} /><RequestCard top={580} show={0.05} dates="Mon 12 – Thu 15" guests="4 guests" send={w("request") + 0.05} /><UrlCallout at={w("hamlet")} top={1200} /></> : <ZeroNow top={520} show={w("nothing") - 0.15} yes={w("yes")} />}</Paper>); };
  const B7 = () => { const w = inBeat(V, 7); const t = useSec(); const d = total(V) - at(V, 7); return (
    <AbsoluteFill><Room src="uses/desk.jpg" pos="78% 50%" p={clamp(t / d)} zoom={[1.02, 1.12]} filter="brightness(1.02)" /><Shade top={0.88} bottom={0.95} /><Close rows={[["Good ideas", 0.05], ["need *room.*", w("need") - 0.08]]} url={w("hamlet")} size={158} top={190} /></AbsoluteFill>); };
  const sfx: Sfx[] = [
    { at: at(V, 0, "four") - 0.05, name: "pop", vol: 0.35 }, { at: at(V, 0, "three") - 0.05, name: "page", vol: 0.4 }, { at: at(V, 0, "hotel"), name: "thud", vol: 0.25 }, { at: at(V, 1, "very"), name: "impact", vol: 0.3 }, { at: at(V, 1, "very") + 0.4, name: "impact", vol: 0.25 },
    { at: at(V, 2) + 0.05, name: "riser", vol: 0.2 }, { at: at(V, 2, "home"), name: "chime", vol: 0.3 }, { at: at(V, 3, "boardroom") - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 3, "breakout") - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 3, "real") - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 3, "ideas"), name: "spark", vol: 0.3 },
    { at: at(V, 5, "wifi"), name: "pop", vol: 0.35 }, { at: at(V, 5, "power"), name: "pop", vol: 0.35 }, { at: at(V, 5, "guest"), name: "pop", vol: 0.35 }, { at: at(V, 6, "request") + 0.05, name: "tap", vol: 0.5 }, { at: at(V, 6, "hamlet"), name: "pop", vol: 0.4 }, { at: at(V, 6, "yes"), name: "ding", vol: 0.4 }, { at: at(V, 7, "hamlet"), name: "chime", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: BLUE }}>
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />, <B7 />]}</Beats>
      <UrlBug /><Captions vid={V} until={L[7].start - 0.12} /><Fine>Illustrative scenes. AI-generated people.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
