import React from "react";
import { AbsoluteFill } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Fine, Grain, Person, RequestCard, Room, Shade, Title, at, inBeat, lerp } from "./kit";

/* 2 · Rest: starts in the dark, gets noisy, then the noise leaves. The last joke is the domain itself. */
const V = "useRest";
const NIGHT = "#060d1a";

const Note: React.FC<{ app: string; text: string; p: number; y: number; gone: number; dir: number; hot?: boolean }> = ({ app, text, p, y, gone, dir, hot }) => (
  <div style={{ position: "absolute", left: 70, right: 70, top: y, opacity: p > 0 ? 1 - gone * 0.4 : 0, translate: `${dir * gone * 1250}px ${(1 - p) * -90}px`, rotate: `${dir * gone * 9}deg`, scale: String(0.94 + 0.06 * p), display: "flex", alignItems: "center", gap: 26, background: hot ? "rgba(244,243,239,.97)" : "rgba(222,226,234,.86)", borderRadius: 38, padding: "26px 34px", fontFamily: SANS, color: C.ink, boxShadow: "0 22px 44px rgba(0,0,0,.4)" }}>
    <div style={{ width: 82, height: 82, borderRadius: 22, flex: "none", background: hot ? C.gold2 : C.ink, color: hot ? C.ink : C.paper, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 48, fontWeight: 600 }}>{app[0]}</div>
    <div style={{ flex: 1 }}><div style={{ fontSize: 28, fontWeight: 600, color: C.muted }}>{app}</div><div style={{ fontSize: 42, fontWeight: 700, letterSpacing: "-0.01em" }}>{text}</div></div>
    <div style={{ fontSize: 26, color: C.muted, alignSelf: "flex-start" }}>now</div>
  </div>
);

const Clock: React.FC<{ h: number; size: number }> = ({ h, size }) => (
  <svg width={size} height={size} viewBox="0 0 200 200">
    <circle cx="100" cy="100" r="94" fill="rgba(244,243,239,.96)" stroke={C.gold2} strokeWidth="6" />
    {[...Array(12)].map((_, i) => <rect key={i} x="98" y="16" width="4" height={i % 3 ? 9 : 17} fill={C.ink} transform={`rotate(${i * 30} 100 100)`} />)}
    <rect x="96" y="50" width="8" height="54" rx="4" fill={C.ink} transform={`rotate(${h * 30} 100 100)`} />
    <rect x="97" y="28" width="6" height="76" rx="3" fill={C.gold} transform={`rotate(${h * 360} 100 100)`} /><circle cx="100" cy="100" r="8" fill={C.ink} />
  </svg>
);

export const RestFilm: React.FC = () => {
  const L = lines(V);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); const r = w("rest", 1); return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Room src="hero-sample-bedroom.jpg" pos="44% 50%" p={clamp(t / 5)} blur={10} filter="brightness(.2) saturate(.7)" />
      {[0, 1, 2].map((i) => { const k = clamp((t - r - i * 0.28) / 2.2); return k > 0 ? <div key={i} style={{ position: "absolute", left: 540 - 900 * k, top: 800 - 900 * k, width: 1800 * k, height: 1800 * k, borderRadius: "50%", border: `3px solid rgba(212,178,104,${0.5 * (1 - k)})` }} /> : null; })}
      <Title rows={[["When last", w("when") + 0.05], ["did you *rest?*", w("rest") - 0.2]]} top={480} size={156} align="center" out={w("i") - 0.12} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, textAlign: "center", fontFamily: SERIF, fontSize: 190, letterSpacing: "-0.04em", color: "rgba(244,243,239,.5)", opacity: seg(t, w("sleep") - 0.12, 0.3) * (1 - seg(t, r - 0.15, 0.2)) }}>
        <span style={{ position: "relative", display: "inline-block" }}>sleep<span style={{ position: "absolute", left: "-6%", top: "59%", height: 12, width: `${112 * seg(t, w("sleep") + 0.12, 0.3)}%`, background: C.gold2, borderRadius: 6 }} /></span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, textAlign: "center", fontFamily: SERIF, fontSize: lerp(230, 290, seg(t, r - 0.1, 1.6, E.soft)), letterSpacing: "-0.045em", lineHeight: 1.2, color: C.gold2, opacity: seg(t, r - 0.12, 0.3) }}>Rest.</div>
    </AbsoluteFill>); };
  const NOTES: [string, string, string | null, number][] = [["Kitchen", "The dishes", "dishes", 0], ["Gate", "Somebody is at the gate", "gate", 0], ["Email", "Just one more thing…", "email", 0], ["Family group", "48 unread messages", null, 0.35], ["Landlord", "Small meeting this evening", null, 0.6]];
  const Noise: React.FC<{ gone: number }> = ({ gone }) => { const w = inBeat(V, 1); const t = useSec(); return (<>
    {NOTES.map(([a, x, k, d], i) => { const s = gone > 0 ? -1 : (k ? w(k) - 0.08 : w("email") + d); return <Note key={a} app={a} text={x} p={seg(t, s, 0.4, E.back)} y={640 + i * 168} gone={seg(gone, i * 0.1, 0.5, E.inOut)} dir={i % 2 ? 1 : -1} hot={k !== null} />; })}
  </>); };
  const B1 = () => { const w = inBeat(V, 1); const t = useSec(); const n = seg(t, w("dishes"), 3); return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Room src="cast/35-bg.jpg" p={clamp(t / 5)} filter="brightness(.62) saturate(.8)" blur={3} /><Person n={35} y={lerp(0, -30, n)} s={lerp(1.0, 1.1, n)} filter="brightness(.8) saturate(.9)" /><Shade top={0.92} bottom={0.8} c="6,13,26" />
      <Title rows={[["At home, there's", 0.1], ["always *something.*", w("something") - 0.35]]} top={200} size={112} /><Noise gone={0} />
    </AbsoluteFill>); };
  const B2 = () => { const w = inBeat(V, 2); const t = useSec(); const c = w("country"), h = w("house"); const far = seg(t, w("not") - 0.05, 0.6), x = seg(t, c, 0.25), near = seg(t, h - 0.05, 0.6, E.inOut); return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${NIGHT}, #10203d)` }}>
      <Title rows={[["So *leave.*", 0.04]]} top={210} size={190} out={w("not") - 0.1} />
      <Title rows={[["Not the *country.*", w("not") - 0.02]]} top={210} size={124} out={w("just") - 0.08} color="rgba(244,243,239,.9)" gold="#e08a74" />
      <Title rows={[["Just the *house.*", w("just") - 0.02]]} top={210} size={138} />
      <svg width="1080" height="1100" viewBox="0 0 1080 1100" style={{ position: "absolute", top: 460, left: 0 }}>
        <g opacity={(1 - near * 0.85)}>
          <path d="M210 820 Q420 60 1010 170" fill="none" stroke="#e08a74" strokeWidth="6" strokeDasharray="4 20" strokeLinecap="round" opacity={far} />
          {(() => { const q = far * 0.72, m = 1 - q, px = m * m * 210 + 2 * m * q * 420 + q * q * 1010, py = m * m * 820 + 2 * m * q * 60 + q * q * 170; return <g transform={`translate(${px} ${py}) rotate(${-46 + q * 62}) scale(1.5)`} opacity={far}><path d="M34 0 L8 -7 L-8 -30 L-16 -30 L-8 -6 L-26 -4 L-34 -14 L-40 -14 L-36 0 L-40 14 L-34 14 L-26 4 L-8 6 L-16 30 L-8 30 L8 7Z" fill={C.paper} /></g>; })()}
          <g stroke="#e08a74" strokeWidth="20" strokeLinecap="round" opacity={x}><path d={`M570 180 l${230 * x} ${230 * x}`} /><path d={`M800 180 l${-230 * x} ${230 * x}`} /></g>
        </g>
        <path d="M210 820 Q440 700 690 800" fill="none" stroke={C.gold2} strokeWidth="9" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - near} />
        <g transform="translate(210 820)"><circle r="64" fill="#24344f" stroke="rgba(244,243,239,.4)" strokeWidth="3" /><path d="M-30 6 L0 -24 L30 6 V30 H-30Z" fill="none" stroke={C.paper} strokeWidth="6" strokeLinejoin="round" /></g>
        <g transform={`translate(690 800) scale(${0.6 + 0.4 * seg(t, h + 0.3, 0.4, E.back)})`} opacity={near > 0.6 ? 1 : 0}><circle r="104" fill={C.gold2} /><path d="M-46 30 V-26 M-46 6 H46 V30 M-46 6 H-6 V-10 H26 Q46 -10 46 6" fill="none" stroke={C.ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /></g>
        <text x="210" y="940" textAnchor="middle" fontFamily={SANS} fontSize="36" fontWeight="600" fill="rgba(244,243,239,.75)">Your house</text>
        <text x="690" y="960" textAnchor="middle" fontFamily={SANS} fontSize="40" fontWeight="700" fill={C.gold2} opacity={seg(t, h + 0.4, 0.3)}>Somewhere quiet</text>
      </svg>
    </AbsoluteFill>); };
  const B3 = () => { const w = inBeat(V, 3); const t = useSec(); const chip = (name: string, k: string, i: number) => { const p = seg(t, w(k) - 0.08, 0.4, E.back); return <div key={name} style={{ position: "absolute", left: 70 + [0, 262, 512][i], top: 200, opacity: p > 0 ? 1 : 0, scale: String(0.8 + 0.2 * p), background: C.gold2, color: C.ink, borderRadius: 999, fontFamily: SANS, fontWeight: 700, fontSize: 60, padding: "18px 44px" }}>{name}</div>; }; return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Room src="hero-sample-bedroom.jpg" pos="44% 50%" p={clamp(t / 5.4)} zoom={[1.0, 1.16]} filter={`brightness(${lerp(0.25, 0.95, seg(t, 0, 0.9, E.soft))})`} /><Shade top={0.9} bottom={0.75} c="6,13,26" />
      {chip("Ikoyi", "ikoyi", 0)}{chip("Yaba", "yaba", 1)}{chip("Lekki", "lekki", 2)}
      <Title rows={[["Nobody needs", w("nobody") - 0.08], ["*anything* from you.", w("anything") - 0.1]]} top={350} size={112} />
    </AbsoluteFill>); };
  const B4 = () => { const w = inBeat(V, 4); const t = useSec(); const h = lerp(6, 10, seg(t, 0.1, w("ten") + 0.15, E.inOut)); const sun = seg(t, 0, 4.2, E.soft); const done = seg(t, w("nothing") - 0.02, 0.35, E.back); return (
    <AbsoluteFill style={{ background: "#2a2a31" }}>
      <Room src="cast/32-bg.jpg" p={sun} blur={8} filter="brightness(.95)" /><Person n={32} s={lerp(1.0, 1.06, sun)} y={110} filter={`brightness(${lerp(0.8, 1.05, sun)})`} />
      <div style={{ position: "absolute", left: lerp(-900, 200, sun), top: -200, width: 1000, height: 2400, rotate: "16deg", background: "linear-gradient(90deg, rgba(255,214,150,0), rgba(255,214,150,.34), rgba(255,214,150,0))", mixBlendMode: "screen" }} /><Shade top={0.55} bottom={0.88} c="20,20,28" />
      <Title rows={[["Sleep till *ten.*", 0.08]]} top={190} size={122} out={w("eat") - 0.1} /><Title rows={[["Eat when *you like.*", w("eat") - 0.04]]} top={190} size={116} out={w("do") - 0.1} /><Title rows={[["Do *absolutely*", w("do") - 0.04], ["*nothing.*", w("nothing") - 0.12]]} top={190} size={122} />
      <div style={{ position: "absolute", left: 70, top: 1130, display: "flex", gap: 34, alignItems: "center" }}>
        <Clock h={h} size={230} />
        <div style={{ background: "rgba(244,243,239,.96)", borderRadius: 36, padding: "28px 40px", fontFamily: SANS, color: C.ink, width: 610, opacity: seg(t, w("do") - 0.1, 0.35), translate: `${(1 - seg(t, w("do") - 0.1, 0.45)) * 80}px 0` }}>
          <div style={{ fontSize: 30, fontWeight: 600, color: C.muted }}>To do today</div>
          <div style={{ display: "flex", alignItems: "center", gap: 22, fontFamily: SERIF, fontSize: 66, marginTop: 8 }}><svg width="58" height="58" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill={done > 0 ? C.ok : "none"} stroke={done > 0 ? C.ok : C.muted} strokeWidth="3" /><path d="M12 23 L19 30 L32 15" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset={40 * (1 - clamp(done))} /></svg>Nothing</div>
        </div>
      </div>
    </AbsoluteFill>); };
  const B5 = () => { const w = inBeat(V, 5); const t = useSec(); const z = seg(t, w("nothing") - 0.15, 0.45, E.back), y = seg(t, w("yes") - 0.05, 0.4, E.back); return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Room src="hero-sample-lounge.jpg" pos="36% 50%" p={clamp(t / 4)} blur={9} filter="brightness(.5)" /><Shade top={0.6} bottom={0.8} c="6,13,26" />
      <RequestCard top={190} show={0.02} dates="Sat 10 – Sun 11" guests="1 guest" send={w("request") + 0.1} />
      {t < w("you") - 0.1 && <UrlCallout at={w("hamlet")} top={900} />}
      <div style={{ position: "absolute", left: 0, right: 0, top: 830, textAlign: "center", fontFamily: SERIF, fontSize: 400, lineHeight: 1, letterSpacing: "-0.05em", color: C.paper, opacity: z > 0 ? 1 : 0, scale: String(0.8 + 0.2 * z) }}>₦0</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1290, display: "flex", justifyContent: "center", opacity: z > 0 ? 1 : 0 }}><div style={{ borderRadius: 999, padding: "22px 46px", fontFamily: SANS, fontWeight: 700, fontSize: 48, background: y > 0 ? C.gold2 : "rgba(255,255,255,.12)", color: y > 0 ? C.ink : C.paper, border: `3px solid ${y > 0 ? C.gold2 : "rgba(255,255,255,.35)"}` }}>{y > 0 ? "The host says yes" : "until the host says yes"}</div></div>
    </AbsoluteFill>); };
  const B6 = () => { const w = inBeat(V, 6); const t = useSec(); const g = w("hamlet"); const m = seg(t, g - 0.35, 0.6, E.inOut); const r = (a: number) => ({ opacity: seg(t, a, 0.5), translate: `0 ${(1 - seg(t, a, 0.5)) * 26}px` }); const size = lerp(330, 196, m); return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 50% at 50% 42%, #16264a, ${NIGHT} 75%)` }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: lerp(560, 620, m), display: "flex", justifyContent: "center", alignItems: "baseline", fontFamily: SERIF, fontWeight: 460, letterSpacing: "-0.045em", lineHeight: 1.2, whiteSpace: "nowrap" }}>
        <span style={{ fontSize: size, color: C.paper, maxWidth: `${lerp(0, 4, m)}em`, overflow: "hidden", opacity: m, display: "inline-block" }}>hamlet.</span>
        <span style={{ fontSize: size, color: C.gold2, opacity: seg(t, 0.02, 0.35), textShadow: `0 0 ${60 * m}px rgba(212,178,104,.55)` }}>{m > 0 ? "rest" : "Rest."}</span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 430, textAlign: "center", fontFamily: SERIF, fontSize: 84, color: C.paper, opacity: seg(t, w("it's") - 0.05, 0.35) }}>It's in the name.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 960, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 48, color: C.paper, ...r(g + 0.9) }}>Find what you need.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1240, display: "flex", justifyContent: "center", alignItems: "center", gap: 22, ...r(g + 1.2) }}><Mark stem={C.paper} bar={C.gold2} size={78} /><span style={{ fontFamily: SERIF, fontSize: 64, fontWeight: 480, letterSpacing: ".02em", color: C.paper }}>HAMLET.</span></div>
    </AbsoluteFill>); };
  const sfx: Sfx[] = [
    { at: at(V, 1, "dishes"), name: "notify", vol: 0.45 }, { at: at(V, 1, "gate"), name: "notify", vol: 0.45 }, { at: at(V, 1, "email"), name: "notify", vol: 0.45 }, { at: at(V, 1, "email") + 0.35, name: "notify", vol: 0.35 }, { at: at(V, 1, "email") + 0.6, name: "buzz", vol: 0.3 },
    { at: at(V, 2) + 0.02, name: "whoosh", vol: 0.4 }, { at: at(V, 2, "country"), name: "stamp", vol: 0.3 }, { at: at(V, 4, "nothing"), name: "ding", vol: 0.25 },
    { at: at(V, 5, "request") + 0.1, name: "tap", vol: 0.4 }, { at: at(V, 5, "yes"), name: "chime", vol: 0.25 }, { at: at(V, 6, "hamlet"), name: "chime", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />]}</Beats>
      <Grain o={0.05} /><UrlBug /><Captions vid={V} until={L[6].start - 0.12} /><Fine>Illustrative scenes. AI-generated person.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.75} />
    </AbsoluteFill>
  );
};
