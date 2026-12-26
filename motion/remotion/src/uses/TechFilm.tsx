import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Close, Fine, Grain, Person, RequestCard, Room, Shade, Title, ZeroNow, at, inBeat, lerp, total } from "./kit";

/* 6 · Tech: a working day inside an editor. The upload dies at 94%; the fix is written as passing checks. */
const V = "useTech";
const BG = "#0a0d14", PANEL = "#121826", EDGE = "#27324a", MINT = "#63e6be", RED = "#ff6b5e", DIM = "#6b7a99", MONO = "'DejaVu Sans Mono', 'Liberation Mono', monospace";

type Tok = [string, string];
const CODE: Tok[][] = [
  [["const ", "#c9b3f5"], ["release", "#8fc7ff"], [" = await ", "#c9b3f5"], ["build", MINT], ["({", "#d7deeb"]],
  [["  client: ", "#d7deeb"], ['"Invoice app v2"', "#f0c987"], [",", "#d7deeb"]],
  [["  due: ", "#d7deeb"], ['"end of day"', "#f0c987"], [",", "#d7deeb"]],
  [["  tests: ", "#d7deeb"], ["passing", MINT], [",", "#d7deeb"]],
  [["});", "#d7deeb"]],
  [["await ", "#c9b3f5"], ["upload", MINT], ["(release);", "#d7deeb"]],
];
const Editor: React.FC<{ chars: number; top?: number; dim?: number }> = ({ chars, top = 560, dim = 0 }) => {
  const t = useSec(); let left = chars;
  return (
    <div style={{ position: "absolute", left: 50, right: 50, top, height: 640, background: PANEL, border: `2px solid ${EDGE}`, borderRadius: 28, overflow: "hidden", boxShadow: "0 40px 90px rgba(0,0,0,.55)", filter: dim ? `brightness(${1 - dim})` : undefined }}>
      <div style={{ height: 74, borderBottom: `2px solid ${EDGE}`, display: "flex", alignItems: "center", gap: 14, padding: "0 28px" }}>{["#ff6b5e", "#f0c14b", "#4fce7d"].map((c) => <div key={c} style={{ width: 20, height: 20, borderRadius: 10, background: c }} />)}<span style={{ marginLeft: 20, fontFamily: MONO, fontSize: 28, color: DIM }}>release.ts</span></div>
      <div style={{ padding: "34px 30px", fontFamily: MONO, fontSize: 39, lineHeight: 1.92, whiteSpace: "pre" }}>
        {CODE.map((ln, i) => { const shown = left > 0; const row = (<div key={i} style={{ display: "flex", opacity: shown || i === 0 ? 1 : 0.25 }}><span style={{ width: 62, color: "#3d4a66" }}>{i + 1}</span>{ln.map(([s, c], j) => { const n = clamp(left, 0, s.length); left -= s.length; return <span key={j} style={{ color: c }}>{s.slice(0, Math.floor(n))}</span>; })}{shown && left <= 0 && <span style={{ width: 20, height: 46, marginTop: 12, background: MINT, opacity: Math.floor(t * 3) % 2 ? 0.2 : 1 }} />}</div>); return row; })}
      </div>
    </div>
  );
};

const Msg: React.FC<{ text: React.ReactNode; p: number; top: number; me?: boolean; name?: string }> = ({ text, p, top, me, name }) => (
  <div style={{ position: "absolute", top, left: me ? undefined : 70, right: me ? 70 : undefined, opacity: p > 0 ? 1 : 0, scale: String(0.82 + 0.18 * p), transformOrigin: me ? "right bottom" : "left bottom" }}>
    {name && <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 28, color: "#b8c4da", margin: "0 0 8px 10px" }}>{name}</div>}
    <div style={{ background: me ? C.gold2 : "#fff", color: me ? C.ink : "#1a2030", fontFamily: SANS, fontWeight: 600, fontSize: 48, padding: "24px 36px", borderRadius: me ? "34px 34px 8px 34px" : "34px 34px 34px 8px", boxShadow: "0 24px 50px rgba(0,0,0,.45)" }}>{text}</div>
  </div>
);

const Wifi: React.FC<{ size: number; lost: number; c?: string }> = ({ size, lost, c = "#fff" }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke={lost > 0 ? RED : c} strokeWidth="9" strokeLinecap="round"><path d="M12 42 Q50 8 88 42" opacity={lost > 0 ? 0.3 : 1} /><path d="M26 58 Q50 36 74 58" opacity={lost > 0 ? 0.3 : 1} /><path d="M39 73 Q50 63 61 73" opacity={lost > 0 ? 0.3 : 1} /><circle cx="50" cy="86" r="4" fill={lost > 0 ? RED : c} /><path d={`M16 90 l${68 * lost} ${-76 * lost}`} opacity={lost > 0 ? 1 : 0} /></svg>
);

const Bars: React.FC<{ on: number; size?: number }> = ({ on, size = 1 }) => <div style={{ display: "flex", alignItems: "flex-end", gap: 14 * size }}>{[0, 1, 2, 3].map((i) => <div key={i} style={{ width: 44 * size, height: (54 + i * 46) * size, borderRadius: 10 * size, background: i < on ? RED : "rgba(255,255,255,.18)" }} />)}</div>;

export const TechFilm: React.FC = () => {
  const L = lines(V);
  const chars = CODE.flat().reduce((n, [s]) => n + s.length, 0);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 60% at 50% 30%, #16203a, ${BG} 75%)` }}>
      <Editor chars={lerp(20, chars, clamp(t / (L[1].start - 0.4)))} top={360} />
      <Msg name="Client" text="Can we have it by end of day?" p={seg(t, w("client") + 0.1, 0.35, E.back)} top={1070} /><Msg me text="No problem." p={seg(t, w("no") - 0.1, 0.35, E.back)} top={1280} />
      <Title rows={[["*Client work.* Due today.", 0.05]]} top={205} size={84} />
    </AbsoluteFill>); };
  const B1 = () => { const w = inBeat(V, 1); const t = useSec(); const off = w("goes"), stop = w("stops"); const pc = t < stop ? lerp(71, 94, clamp(t / stop)) : 94; const cut = t > off ? (t < off + 0.08 ? 0.2 : t < off + 0.15 ? 0.7 : 1) : 0; const stuck = t > stop; const j = stuck ? Math.sin(t * 50) * 5 * Math.max(0, 1 - (t - stop) * 1.6) : 0; return (
    <AbsoluteFill style={{ background: BG }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 60% at 50% 30%, #1d2b4d, rgba(10,13,20,0) 75%)", opacity: 1 - cut }} />
      <Editor chars={chars} top={470} dim={0.35 + 0.4 * cut} />
      <Title rows={[["Then the *light goes.*", 0.04]]} top={190} size={112} gold={RED} out={w("ninety") - 0.2} />
      <div style={{ position: "absolute", left: 50 + j, right: 50 - j, top: 660, background: "#1a2236", border: `3px solid ${stuck ? RED : EDGE}`, borderRadius: 32, padding: "38px 42px", boxShadow: "0 50px 100px rgba(0,0,0,.65)", opacity: seg(t, 0.05, 0.3) }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: SANS, fontWeight: 700, fontSize: 42, color: "#fff" }}><span>{stuck ? "Connection lost" : "Uploading release"}</span><Wifi size={84} lost={seg(t, off + 0.35, 0.3)} /></div>
        <div style={{ height: 34, borderRadius: 17, background: "#0c1220", marginTop: 26, overflow: "hidden" }}><div style={{ width: `${pc}%`, height: "100%", borderRadius: 17, background: stuck ? RED : MINT }} /></div>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, color: "#9fb0d0", marginTop: 20 }}>{stuck ? `Retrying${".".repeat(1 + (Math.floor(t * 3) % 3))}` : "Do not close this window"}</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 160, textAlign: "center", fontFamily: SERIF, fontSize: 410, letterSpacing: "-0.05em", lineHeight: 1.05, color: RED, opacity: seg(t, w("ninety") - 0.1, 0.1), scale: String(1.18 - 0.18 * seg(t, w("ninety") - 0.1, 0.3)) }}>{w("ninety") - 0.1 < t ? "94%" : ""}</div>
    </AbsoluteFill>); };
  const B2 = () => { const w = inBeat(V, 2); const t = useSec(); const n = w("network"), c = w("client") - 0.1; const d = L[3].start - L[2].start; return (
    <AbsoluteFill style={{ background: BG }}>
      <Room src="cast/23-bg.jpg" p={clamp(t / d)} filter="brightness(.4) saturate(.6)" blur={2} /><Person n={t < c ? 23 : 34} y={t < c ? 60 : 40} s={lerp(1.0, 1.07, clamp(t / d))} filter="brightness(.72) saturate(.85)" /><Shade top={0.92} bottom={0.9} c="10,13,20" />
      <Title rows={[["Switch to *phone.*", 0.04]]} top={190} size={120} gold={MINT} out={w("one") - 0.1} /><Title rows={[["*One bar.*", w("one") - 0.06]]} top={190} size={160} gold={RED} out={c} /><Title rows={[["And the client", c + 0.02], ["is *typing.*", w("typing") - 0.12]]} top={190} size={124} gold={RED} />
      <div style={{ position: "absolute", right: 90, top: 1240, opacity: seg(t, w("one") - 0.1, 0.15) * (1 - seg(t, c, 0.15)) }}><Bars on={t < n ? 1 : Math.floor(t * 5) % 3 ? 1 : 0} /></div>
      <Msg name="Client" text={<span style={{ display: "inline-flex", gap: 16, padding: "14px 6px" }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 28, height: 28, borderRadius: 14, background: "#8c97ad", translate: `0 ${-14 * Math.max(0, Math.sin(t * 7 - i * 0.9))}px` }} />)}</span>} p={seg(t, c + 0.1, 0.35, E.back)} top={1290} />
    </AbsoluteFill>); };
  const B3 = () => { const w = inBeat(V, 3); const t = useSec(); const sis = w("tech", 1) - 0.1, turn = w("you") - 0.12, need = w("you", 1) - 0.12, ws = w("workspace"); const open = seg(t, ws - 0.15, 0.7, E.inOut); return (
    <AbsoluteFill style={{ background: BG }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 540, height: 1920, overflow: "hidden", translate: `${-open * 560}px 0`, background: "linear-gradient(180deg,#1e3a5c,#101a2c)" }}><div style={{ position: "absolute", left: -330, top: 0, width: 1080, height: 1920 }}><Person n={31} y={210} s={1.12} filter={`brightness(${t < turn ? 1 : 0.75})`} /></div></div>
      <div style={{ position: "absolute", right: 0, top: 0, width: 540, height: 1920, overflow: "hidden", translate: `${lerp(560, 0, seg(t, sis, 0.35, E.out)) + open * 560}px 0`, background: "linear-gradient(180deg,#6d4a1c,#2a1c0d)" }}><div style={{ position: "absolute", left: -270, top: 0, width: 1080, height: 1920 }}><Person n={29} y={130} s={0.98} filter={`brightness(${t < turn ? 1.02 : 0.75})`} /></div></div>
      {open > 0 && <AbsoluteFill style={{ clipPath: `inset(0 ${50 - open * 50}% 0 ${50 - open * 50}%)` }}><Room src="uses/desk.jpg" pos="78% 50%" p={open} zoom={[1.12, 1.03]} filter="brightness(1.05)" /></AbsoluteFill>}
      <Shade top={0.88} bottom={0.8} c="10,13,20" />
      <div style={{ position: "absolute", left: 0, width: 540, top: 230, textAlign: "center", fontFamily: SERIF, fontSize: 116, letterSpacing: "-0.03em", color: C.paper, opacity: 1 - seg(t, turn - 0.15, 0.15) }}>Tech bro.</div>
      <div style={{ position: "absolute", left: 540, width: 540, top: 230, textAlign: "center", fontFamily: SERIF, fontSize: 116, letterSpacing: "-0.03em", color: C.gold2, opacity: seg(t, sis + 0.1, 0.2) * (1 - seg(t, turn - 0.15, 0.15)) }}>Tech sis.</div>
      <Title rows={[["You don't need", turn], ["a new *career.*", w("career") - 0.15]]} top={190} size={122} gold={RED} out={need} /><Title rows={[["You need a", need + 0.02], ["better *workspace.*", ws - 0.15]]} top={190} size={118} />
    </AbsoluteFill>); };
  const B4 = () => { const w = inBeat(V, 4); const t = useSec(); const wf = w("wifi"), bp = w("backup"); const chk = (name: string, val: string, a: number) => { const p = seg(t, a + 0.15, 0.35, E.back), run = t > w("check"); return (
    <div key={name} style={{ display: "flex", alignItems: "center", gap: 30, padding: "40px 44px", borderTop: `2px solid ${EDGE}` }}>
      {p > 0 ? <svg width="76" height="76" viewBox="0 0 44 44" style={{ scale: String(0.7 + 0.3 * p) }}><circle cx="22" cy="22" r="21" fill={MINT} /><path d="M12 23 L19 30 L32 15" fill="none" stroke={BG} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg> : <svg width="76" height="76" viewBox="0 0 44 44" style={{ rotate: `${run ? t * 400 : 0}deg` }}><circle cx="22" cy="22" r="18" fill="none" stroke={EDGE} strokeWidth="5" /><path d="M22 4 a18 18 0 0 1 18 18" fill="none" stroke="#f0c14b" strokeWidth="5" strokeLinecap="round" /></svg>}
      <span style={{ flex: 1, fontFamily: SANS, fontWeight: 700, fontSize: 58, color: "#fff" }}>{name}</span><span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 42, color: p > 0 ? MINT : DIM }}>{p > 0 ? val : "checking"}</span></div>); }; return (
    <AbsoluteFill style={{ background: BG }}>
      <Room src="uses/desk.jpg" pos="78% 50%" p={0} zoom={[1.03, 1.03]} filter={`brightness(${lerp(1.05, 0.5, seg(t, w("on") - 0.1, 0.4))})`} blur={10 * seg(t, w("on") - 0.1, 0.4)} /><Shade top={0.85} bottom={0.8} c="10,13,20" />
      <Title rows={[["Work from a home", 0.05], ["that's *ready for it.*", w("ready") - 0.12]]} top={190} size={112} out={w("on") - 0.1} /><Title rows={[["On the listing,", w("on") - 0.06], ["check *two things.*", w("check") - 0.1]]} top={190} size={116} />
      <div style={{ position: "absolute", left: 50, right: 50, top: 640, background: PANEL, border: `2px solid ${EDGE}`, borderRadius: 34, overflow: "hidden", boxShadow: "0 50px 100px rgba(0,0,0,.6)", opacity: seg(t, w("on"), 0.3), translate: `0 ${(1 - seg(t, w("on"), 0.5)) * 90}px` }}>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "32px 44px", fontFamily: SANS, fontWeight: 700, fontSize: 38, color: "#b8c4da" }}><span>Listing checks</span><span style={{ fontWeight: 500, fontSize: 28 }}>Illustrative</span></div>
        {chk("Wi-Fi", "Listed", wf)}{chk("Backup power", "Inverter", bp)}
        <div style={{ padding: "30px 44px", borderTop: `2px solid ${EDGE}`, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: BG, background: MINT, opacity: seg(t, w("power") + 0.35, 0.2), textAlign: "center" }}>2 of 2 checked. Now ask the host.</div>
      </div>
    </AbsoluteFill>); };
  const B5 = () => { const w = inBeat(V, 5); return (
    <AbsoluteFill style={{ background: BG }}><Room src="uses/desk.jpg" pos="78% 50%" p={0} zoom={[1.03, 1.03]} filter="brightness(.5)" blur={10} /><Shade top={0.85} bottom={0.8} c="10,13,20" />
      <Title rows={[["Ask the host the", 0.04], ["*real question.*", w("real") - 0.12]]} top={190} size={118} />
      <RequestCard top={580} show={0.1} dates="Mon 12 – Wed 14" guests="1 guest" note="I have a video call at midnight. Will the Wi-Fi and the inverter be on for it?" type={[w("can") - 0.1, w("midnight") + 0.2]} send={w("midnight") + 0.5} />
    </AbsoluteFill>); };
  const B6 = () => { const w = inBeat(V, 6); const t = useSec(); return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 60% at 50% 40%, #16203a, ${BG} 75%)` }}>
      {t < w("you") - 0.12 ? <><Title rows={[["Find it at", 0.04]]} top={620} size={160} align="center" /><UrlCallout at={w("hamlet")} top={860} /></> : <ZeroNow top={520} show={w("nothing") - 0.15} yes={w("yes")} />}
    </AbsoluteFill>); };
  const B7 = () => { const w = inBeat(V, 7); const t = useSec(); const d = total(V) - at(V, 7); const node = (x: number, a: number, moon?: boolean) => { const p = seg(t, a - 0.05, 0.35, E.back); return <g transform={`translate(${x} 60) scale(${0.6 + 0.4 * p})`}><circle r="40" fill={p > 0 ? (moon ? C.gold2 : MINT) : "#24304a"} />{moon ? <path d="M10 -20 A22 22 0 1 0 20 12 A17 17 0 0 1 10 -20Z" fill={C.ink} /> : <path d="M-15 1 L-4 12 L16 -11" fill="none" stroke={BG} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" opacity={clamp(p)} />}</g>; }; return (
    <AbsoluteFill><Room src="hero-sample-bedroom.jpg" pos="44% 50%" p={clamp(t / d)} zoom={[1.02, 1.12]} filter={`brightness(${lerp(0.75, 0.62, seg(t, w("sleep"), 1.5))})`} /><Shade top={0.92} bottom={0.95} c="10,13,20" />
      <Close rows={[["Push. *Deploy.*", 0.02], ["Then *sleep.*", w("then") - 0.05]]} url={w("hamlet")} size={150} top={190} />
      <svg width="940" height="120" viewBox="0 0 940 120" style={{ position: "absolute", left: 70, top: 560 }}><path d="M50 60 H560" stroke="#3a4a6c" strokeWidth="10" /><path d="M50 60 H560" stroke={MINT} strokeWidth="10" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - clamp((t - w("push")) / (w("sleep") - w("push")))} />{node(50, w("push") + 0.02)}{node(305, w("deploy"))}{node(560, w("sleep"), true)}</svg>
    </AbsoluteFill>); };
  const sfx: Sfx[] = [
    { at: 0.1, name: "typewriter", vol: 0.35 }, { at: at(V, 0, "client") + 0.1, name: "notify", vol: 0.4 }, { at: at(V, 0, "no") - 0.1, name: "pop", vol: 0.4 }, { at: at(V, 1, "goes"), name: "thud", vol: 0.55 }, { at: at(V, 1, "stops"), name: "buzz", vol: 0.4 }, { at: at(V, 1, "ninety") - 0.08, name: "impact", vol: 0.35 },
    { at: at(V, 2, "network"), name: "buzz", vol: 0.25 }, { at: at(V, 2, "typing") - 0.1, name: "notify", vol: 0.3 }, { at: at(V, 3, "tech", 1) - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 3, "workspace") - 0.1, name: "whoosh", vol: 0.4 }, { at: at(V, 3, "workspace") + 0.2, name: "chime", vol: 0.3 },
    { at: at(V, 4, "wifi") + 0.15, name: "ding", vol: 0.3 }, { at: at(V, 4, "backup") + 0.15, name: "ding", vol: 0.3 }, { at: at(V, 4, "power") + 0.35, name: "chime", vol: 0.25 }, { at: at(V, 5, "can"), name: "typewriter", vol: 0.3 }, { at: at(V, 5, "midnight") + 0.5, name: "tap", vol: 0.5 },
    { at: at(V, 6, "hamlet"), name: "pop", vol: 0.4 }, { at: at(V, 6, "yes"), name: "ding", vol: 0.4 }, { at: at(V, 7, "push"), name: "tap", vol: 0.6 }, { at: at(V, 7, "deploy"), name: "ding", vol: 0.3 }, { at: at(V, 7, "sleep"), name: "glass", vol: 0.2 }, { at: at(V, 7, "hamlet"), name: "chime", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />, <B7 />]}</Beats>
      <Grain o={0.05} /><UrlBug /><Captions vid={V} until={L[7].start - 0.12} /><Fine>A dramatisation. AI-generated people.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.6} />
    </AbsoluteFill>
  );
};
