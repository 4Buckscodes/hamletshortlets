import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { UrlBug, UrlCallout } from "../cast/kit";
import { Close, Fine, Person, Room, Shade, Title, ZeroNow, at, inBeat, lerp, total } from "./kit";

/* 3 · In town for the wedding: cloth, cards and tail lights. The party stays at the hall (house rules: no parties or events). */
const V = "useWedding";
const WINE = "#4a1530", CORAL = "#e0674c", TEAL = "#1f6b66", CREAM = "#f6ecd9";

/** Woven cloth: aso-oke style stripes with diamonds, drifting. */
const Cloth: React.FC<{ base?: string; o?: number; speed?: number }> = ({ base = WINE, o = 1, speed = 14 }) => {
  const t = useSec();
  const cols = [C.gold2, CORAL, TEAL, CREAM];
  return (
    <AbsoluteFill style={{ background: base, overflow: "hidden" }}>
      <svg width="1080" height="2160" viewBox="0 0 1080 2160" style={{ position: "absolute", top: -((t * speed) % 240), left: 0, opacity: o }}>
        {[0, 1, 2, 3, 4, 5].map((c) => { const x = 30 + c * 180, k = cols[c % 4]; return (
          <g key={c}>
            <rect x={x} y="0" width="8" height="2160" fill={k} opacity=".55" /><rect x={x + 18} y="0" width="3" height="2160" fill={k} opacity=".45" /><rect x={x + 112} y="0" width="3" height="2160" fill={k} opacity=".45" />
            {[...Array(9)].map((_, r) => { const y = r * 240 + (c % 2 ? 120 : 0); return <g key={r} transform={`translate(${x + 66} ${y})`}><path d="M0 -58 L36 0 L0 58 L-36 0Z" fill="none" stroke={k} strokeWidth="7" opacity=".75" /><path d="M0 -26 L16 0 L0 26 L-16 0Z" fill={k} opacity=".8" /></g>; })}
          </g>); })}
      </svg>
    </AbsoluteFill>
  );
};

const Invite: React.FC<{ children: React.ReactNode; top: number; p: number; rot?: number; h?: number }> = ({ children, top, p, rot = -2, h }) => (
  <div style={{ position: "absolute", left: 90, right: 90, top, height: h, perspective: 1800 }}>
    <div style={{ height: "100%", transform: `rotateX(${(1 - p) * -70}deg) rotateZ(${rot}deg)`, transformOrigin: "50% 0%", opacity: p > 0 ? 1 : 0, background: CREAM, borderRadius: 18, padding: 26, boxShadow: "0 50px 90px rgba(0,0,0,.5)" }}>
      <div style={{ height: "100%", border: `4px solid ${C.gold}`, borderRadius: 8, padding: "56px 40px", textAlign: "center", color: WINE, fontFamily: SERIF, position: "relative", overflow: "hidden" }}>{children}</div>
    </div>
  </div>
);

/** Night traffic: tail lights packed to the horizon, barely moving. */
const Traffic: React.FC<{ o?: number }> = ({ o = 1 }) => {
  const t = useSec();
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: o }}>
      <defs><radialGradient id="tl"><stop offset="0" stopColor="#ffd3c8" /><stop offset=".25" stopColor="#ff4b3e" /><stop offset="1" stopColor="#ff2a1c" stopOpacity="0" /></radialGradient></defs>
      {[...Array(9)].map((_, r) => [...Array(4)].map((__, c) => { const d = (r + ((t * 0.12) % 1)) / 9, z = d * d, y = 860 + z * 1000, s = 12 + z * 120, x = 540 + (c - 1.5) * (70 + z * 520), br = 0.65 + 0.35 * Math.sin(t * 2.1 + r * 1.3 + c * 2); return <g key={`${r}${c}`} opacity={clamp(d * 3) * br}><circle cx={x - s * 0.75} cy={y} r={s * 0.62} fill="url(#tl)" /><circle cx={x + s * 0.75} cy={y} r={s * 0.62} fill="url(#tl)" /></g>; }))}
    </svg>
  );
};

const Ticket: React.FC<{ name: string; sub: string; color: string; p: number; y: number; rot: number }> = ({ name, sub, color, p, y, rot }) => (
  <div style={{ position: "absolute", left: 90, right: 90, top: y, height: 220, rotate: `${rot + (1 - p) * 14}deg`, translate: `${(1 - p) * 900}px 0`, display: "flex", borderRadius: 26, overflow: "hidden", boxShadow: "0 30px 60px rgba(0,0,0,.4)" }}>
    <div style={{ flex: 1, background: color, color: "#fff", padding: "38px 44px" }}><div style={{ fontFamily: SERIF, fontSize: 88, letterSpacing: "-0.03em", lineHeight: 1 }}>{name}</div><div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 34, marginTop: 14, opacity: 0.85 }}>{sub}</div></div>
    <div style={{ width: 190, background: CREAM, borderLeft: "5px dashed rgba(74,21,48,.5)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 800, fontSize: 40, color: WINE }}>Lagos</div>
  </div>
);

export const WeddingFilm: React.FC = () => {
  const L = lines(V);
  const B0 = () => { const w = inBeat(V, 0); const t = useSec(); const far = seg(t, w("far") - 0.55, 0.8, E.inOut); return (
    <><Cloth />
      <Invite top={250} p={seg(t, 0.05, 0.7, E.out)} h={800}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 36, letterSpacing: "-0.01em" }}>You are warmly invited</div>
        <div style={{ fontSize: 176, letterSpacing: "-0.04em", lineHeight: 1, marginTop: 34 }}>The<br />wedding</div>
        <div style={{ display: "flex", justifyContent: "center", gap: 28, marginTop: 44, fontSize: 62 }}><span style={{ opacity: seg(t, w("saturday") - 0.1, 0.3) }}>Saturday</span><span style={{ color: C.gold, opacity: seg(t, w("lekki") - 0.1, 0.3) }}>·</span><span style={{ opacity: seg(t, w("lekki") - 0.1, 0.3) }}>Lekki</span></div>
        <div style={{ fontFamily: SANS, fontSize: 26, marginTop: 34, opacity: 0.65 }}>Illustrative</div>
      </Invite>
      <svg width="1080" height="400" style={{ position: "absolute", left: 0, top: 1130 }}>
        <path d="M130 250 C330 60 420 380 600 210 S860 60 950 190" fill="none" stroke={CREAM} strokeWidth="10" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - far} />
        <g opacity={seg(t, w("you") - 0.05, 0.25)}><circle cx="130" cy="250" r="40" fill={CORAL} /><text x="130" y="346" textAnchor="middle" fontFamily={SANS} fontWeight="700" fontSize="42" fill={CREAM}>You</text></g>
        <g opacity={seg(t, w("far") - 0.1, 0.25)}><circle cx="950" cy="190" r="40" fill={C.gold2} /><text x="950" y="290" textAnchor="middle" fontFamily={SANS} fontWeight="700" fontSize="42" fill={CREAM}>Hall</text></g>
      </svg></>); };
  const B1 = () => { const w = inBeat(V, 1); const t = useSec(); const m = w("makeup") - 0.1, g = w("gele") - 0.1; const bump = t > m && t < g ? Math.max(0, Math.sin((t - m) * 11)) ** 6 : 0; return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#05060d 0%,#140a18 45%,#2a0d14 100%)" }}>
      <Traffic o={t > g ? 1 : 0.55} />
      {t < m && <><div style={{ position: "absolute", top: 200, left: 70, fontFamily: SERIF, fontSize: 116, letterSpacing: "-0.03em", color: C.paper }}>Option one.</div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 520, textAlign: "center", fontFamily: SANS, fontWeight: 800, fontSize: 380, letterSpacing: "-0.05em", color: CORAL, fontVariantNumeric: "tabular-nums", opacity: seg(t, w("wake") - 0.1, 0.12), rotate: `${Math.sin(t * 60) * (t > w("four") - 0.1 ? 1.6 : 0)}deg`, textShadow: "0 0 80px rgba(224,103,76,.6)" }}>4:00</div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 930, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 50, color: "rgba(244,243,239,.8)", opacity: seg(t, w("four") - 0.1, 0.2) }}>in the morning</div></>}
      {t >= m && t < g && <><Title rows={[["Makeup.", 0.0 + m], ["*In the car.*", w("car") - 0.35]]} top={200} size={130} gold={CORAL} />
        <svg width="1080" height="800" viewBox="0 0 1080 800" style={{ position: "absolute", top: 560, left: 0, translate: `0 ${bump * -34}px` }}>
          <path d="M250 330 Q400 210 500 262 Q540 282 580 262 Q680 210 830 330 Q680 470 540 470 Q400 470 250 330Z" fill="#8f2436" /><path d="M250 330 Q540 372 830 330" stroke="#5c1420" strokeWidth="10" fill="none" />
          <path d="M620 250 Q720 224 800 306 Q850 352 890 250 L930 110 L985 190" fill="none" stroke="#e03a55" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - seg(t, w("car") - 0.4, 0.5, E.inOut)} />
        </svg></>}
      {t >= g && <><Person n={40} y={160} s={1.08} rot={lerp(0, 7, seg(t, w("traffic") - 0.1, 0.4, E.back))} filter="brightness(.72) saturate(1.05)" /><Shade top={0.9} bottom={0.7} c="8,6,14" /><Title rows={[["Gele.", g], ["*In traffic.*", w("traffic") - 0.12]]} top={200} size={130} gold={CORAL} /></>}
    </AbsoluteFill>); };
  const B2 = () => { const w = inBeat(V, 2); const t = useSec(); const p = seg(t, w("close") - 0.1, 0.7, E.inOut); return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#0b1633,#1b2c55)" }}>
      {[...Array(40)].map((_, i) => <div key={i} style={{ position: "absolute", left: (i * 277) % 1080, top: (i * 431) % 1100, width: 5, height: 5, borderRadius: 3, background: CREAM, opacity: 0.25 + 0.5 * Math.abs(Math.sin(t * 1.3 + i)) }} />)}
      <Title rows={[["Option two.", 0.05]]} top={190} size={116} out={w("sleep") - 0.08} /><Title rows={[["Sleep *close*", w("sleep") - 0.04], ["to the hall.", w("hall") - 0.3]]} top={190} size={130} />
      <svg width="1080" height="800" viewBox="0 0 1080 800" style={{ position: "absolute", top: 660, left: 0 }}>
        <path d="M0 640 H1080" stroke={CREAM} strokeWidth="4" opacity=".4" />
        <g opacity={seg(t, 0.1, 0.4)}><path d="M610 640 V360 L800 230 L990 360 V640Z" fill={WINE} stroke={C.gold2} strokeWidth="8" strokeLinejoin="round" /><path d="M740 640 V500 Q800 440 860 500 V640" fill={C.gold2} />{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={640 + i * 80} cy={392 - Math.sin((i / 4) * Math.PI) * -26} r="9" fill={Math.floor(t * 4 + i) % 2 ? CORAL : C.gold2} />)}<text x="800" y="712" textAnchor="middle" fontFamily={SANS} fontWeight="700" fontSize="42" fill={CREAM}>The hall</text></g>
        <g transform={`translate(${lerp(-420, 0, p)} 0)`}><rect x="170" y="330" width="270" height="310" rx="14" fill="#24407a" stroke={CREAM} strokeWidth="6" />{[0, 1, 2, 3].map((i) => <rect key={i} x={208 + (i % 2) * 116} y={372 + Math.floor(i / 2) * 110} width="78" height="72" rx="8" fill={i === 1 ? C.gold2 : "#16294f"} />)}<text x="305" y="712" textAnchor="middle" fontFamily={SANS} fontWeight="700" fontSize="42" fill={C.gold2}>You, asleep</text>{[0, 1, 2].map((i) => { const k = (t * 0.5 + i / 3) % 1; return <text key={i} x={410 + k * 50} y={340 - k * 150} fontFamily={SERIF} fontSize={40 + k * 40} fill={CREAM} opacity={(1 - k) * p}>z</text>; })}</g>
        <path d="M460 610 H596" stroke={C.gold2} strokeWidth="10" strokeDasharray="4 20" strokeLinecap="round" opacity={seg(t, w("hall") - 0.1, 0.3)} />
      </svg>
    </AbsoluteFill>); };
  const B3 = () => { const w = inBeat(V, 3); const t = useSec(); const k = w("step") - 0.12; const d = 5.2; if (t < k) return (
    <AbsoluteFill><Room src="hero-sample-living.jpg" pos="72% 50%" p={clamp(t / d)} filter="brightness(1.05)" blur={5} /><Person n={37} y={90} s={lerp(1.06, 1.12, clamp(t / d))} /><Shade top={0.82} bottom={0.8} c="60,18,40" />
      <Title rows={[["Wake up *slowly.*", 0.06]]} top={190} size={120} out={w("get") - 0.1} /><Title rows={[["Get dressed", w("get") - 0.04], ["in *one place.*", w("one") - 0.1]]} top={190} size={124} /></AbsoluteFill>); return (
    <><Cloth base={TEAL} />
      <div style={{ position: "absolute", left: 90, right: 90, top: 430, height: 1010, background: CREAM, borderRadius: 18, padding: 26, rotate: `${lerp(-5, -1.5, seg(t, k, 0.6))}deg`, scale: String(lerp(0.86, 1, seg(t, k, 0.5, E.back))), boxShadow: "0 50px 90px rgba(0,0,0,.5)" }}>
        <div style={{ position: "relative", height: "100%", border: `4px solid ${C.gold}`, borderRadius: 8, overflow: "hidden", background: `linear-gradient(180deg, ${CREAM}, #ecd9b4)` }}><div style={{ position: "absolute", left: -112, top: -330, width: 1080, height: 1920 }}><Person n={40} s={1.04} /></div></div>
      </div>
      <div style={{ position: "absolute", inset: "0 0 auto 0", height: 460, background: `linear-gradient(180deg, ${TEAL}, rgba(31,107,102,.9) 70%, rgba(31,107,102,0))` }} />
      <Title rows={[["Step out looking", k + 0.02], ["like *the invitation.*", w("invitation") - 0.4]]} top={170} size={108} /></>); };
  const B4 = () => { const w = inBeat(V, 4); const t = useSec(); return (
    <><Cloth base="#1b1330" o={0.35} />
      <Ticket name="Conference" sub="Three days of name tags" color={TEAL} p={seg(t, w("conference") - 0.12, 0.5, E.out)} y={470} rot={-2} />
      <Ticket name="Concert" sub="You know all the words" color={CORAL} p={seg(t, w("concert") - 0.12, 0.5, E.out)} y={730} rot={1.5} />
      <Ticket name="Convocation" sub="The whole family is coming" color="#6c3d8f" p={seg(t, w("convocation") - 0.12, 0.5, E.out)} y={990} rot={-1.2} />
      <Title rows={[["Same *idea.*", w("same") - 0.08]]} top={190} size={130} out={w("stay") - 0.1} /><Title rows={[["Stay near the thing", w("stay") - 0.04], ["*you came for.*", w("you") - 0.12]]} top={185} size={106} /></>); };
  const B5 = () => { const w = inBeat(V, 5); const t = useSec(); const hi = seg(t, w("party") - 0.05, 0.35); return (
    <><Cloth o={0.4} />
      <Title rows={[["Leave the *party*", 0.06], ["at the hall.", w("hall") - 0.25]]} top={190} size={124} />
      <div style={{ position: "absolute", left: 70, right: 70, top: 600, background: C.paper, borderRadius: 44, padding: "46px 50px", fontFamily: SANS, color: C.ink, boxShadow: "0 50px 100px rgba(0,0,0,.5)", opacity: seg(t, 0.1, 0.35), translate: `0 ${(1 - seg(t, 0.1, 0.5)) * 80}px` }}>
        <div style={{ fontSize: 36, fontWeight: 700, color: C.muted, marginBottom: 22 }}>House rules</div>
        {["Valid ID at check-in", "Guests within the stated capacity"].map((r) => <div key={r} style={{ fontSize: 48, fontWeight: 600, padding: "28px 0", borderTop: `2px solid ${C.line}` }}>{r}</div>)}
        <div style={{ fontSize: 48, fontWeight: 700, padding: "28px 30px", margin: "0 -30px", borderRadius: 22, background: `rgba(212,178,104,${0.45 * hi})`, borderTop: `2px solid ${hi > 0.1 ? "transparent" : C.line}` }}>No parties or events</div>
        <div style={{ fontSize: 30, color: C.muted, marginTop: 24, opacity: seg(t, w("tell") - 0.1, 0.3) }}>Each home can set its own. Read them before you request.</div>
      </div></>); };
  const B6 = () => { const w = inBeat(V, 6); const t = useSec(); return (
    <><Cloth base="#1b1330" o={0.3} />{t < w("you") - 0.1 ? <><Title rows={[["Start at", 0.05]]} top={620} size={170} align="center" /><UrlCallout at={w("hamlet")} top={860} /></> : <ZeroNow top={520} show={w("nothing") - 0.15} yes={w("yes")} />}</>); };
  const B7 = () => { const w = inBeat(V, 7); const t = useSec(); const d = total(V) - at(V, 7); return (
    <><Cloth /><Person n={39} y={190} s={lerp(1.0, 1.05, clamp(t / d))} filter="brightness(1.04)" /><Shade top={0.92} bottom={0.94} c="50,14,32" />
      <Close rows={[["Arrive *fresh.*", 0.08], ["Dance *till late.*", w("dance") - 0.1]]} url={w("hamlet")} size={136} top={190} /></>); };
  const sfx: Sfx[] = [
    { at: 0.1, name: "page", vol: 0.5 }, { at: at(V, 1, "wake"), name: "buzz", vol: 0.45 }, { at: at(V, 1, "four"), name: "buzz", vol: 0.45 }, { at: at(V, 1, "car") - 0.3, name: "rewind", vol: 0.25 },
    { at: at(V, 2) + 0.05, name: "whoosh", vol: 0.35 }, { at: at(V, 3, "step") - 0.1, name: "page", vol: 0.45 }, { at: at(V, 3, "invitation"), name: "chime", vol: 0.3 },
    { at: at(V, 4, "conference") - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 4, "concert") - 0.1, name: "swoosh", vol: 0.35 }, { at: at(V, 4, "convocation") - 0.1, name: "swoosh", vol: 0.35 },
    { at: at(V, 5, "party"), name: "stamp", vol: 0.35 }, { at: at(V, 6, "hamlet"), name: "pop", vol: 0.4 }, { at: at(V, 6, "yes"), name: "ding", vol: 0.4 }, { at: at(V, 7, "hamlet"), name: "chime", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: WINE }}>
      <Beats vid={V}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />, <B7 />]}</Beats>
      <UrlBug /><Captions vid={V} until={L[7].start - 0.12} /><Fine>A dramatisation. AI-generated people.</Fine>
      <Soundtrack vid={V} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
