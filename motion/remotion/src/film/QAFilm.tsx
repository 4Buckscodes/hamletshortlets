import React from "react";
import { AbsoluteFill } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Tick } from "../explain/ui";
import { C, FilmEnd, GOLD, GoldButton, NIGHT, Reveal, SANS, SERIF, Stage, ease } from "./kit";
import { E, seg } from "../anim";

const VID = "filmQA";
const QS = [
  { q: "Is the caution deposit refundable?", a: "Yes. Itemised, held, returned." },
  { q: "Why can't I see the exact address before I pay?", a: "It unlocks the moment you're confirmed." },
  { q: "Can I pay in dollars or pounds?", a: "Browse in $ or £. Pay in naira." },
  { q: "What happens if the host doesn't accept?", a: "Nothing. You haven't paid a kobo." },
];

/* A comment-style question card floating in 3D */
const QCard: React.FC<{ q: string; t: number; small?: boolean }> = ({ q, t, small }) => {
  const p = ease(t, 0.05, 0.6);
  return (
    <div style={{ perspective: 1800 }}>
      <div style={{ transform: `rotateX(${(1 - p) * 30 + (small ? 0 : Math.sin(t * 0.7) * 2)}deg) rotateY(${small ? 0 : -6}deg)`, opacity: p, background: "#ffffff", borderRadius: 30, padding: small ? "22px 28px" : "34px 40px", boxShadow: "0 40px 90px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: small ? 10 : 18 }}>
          <div style={{ width: small ? 44 : 64, height: small ? 44 : 64, borderRadius: "50%", background: "#d9d2c3", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: small ? 24 : 34, color: C.ink }}>?</div>
          <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: small ? 22 : 28, color: C.muted, letterSpacing: "0.06em" }}>A QUESTION WE HEAR</span>
        </div>
        <div style={{ fontFamily: SERIF, fontSize: small ? 40 : 70, lineHeight: 1.08, letterSpacing: "-0.02em", color: C.ink }}>{q}</div>
      </div>
    </div>
  );
};

const Intro = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 42]}>
      <Reveal text="You asked." at={0.05} top={620} size={140} />
      <Reveal text="We *answered." at={0.9} top={780} size={140} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1040, textAlign: "center", fontFamily: SANS, fontWeight: 700, fontSize: 40, color: GOLD, opacity: ease(t, 2.0, 0.5) }}>Four questions we hear about HAMLET</div>
    </Stage>
  );
};

const Question: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  return (
    <Stage light="rgba(255,255,255,0.08)" spot={[50, 45]}>
      <div style={{ position: "absolute", left: 90, top: 300, fontFamily: SERIF, fontSize: 200, color: "transparent", WebkitTextStroke: `3px ${GOLD}`, opacity: ease(t, 0, 0.5) }}>Q{n + 1}</div>
      <div style={{ position: "absolute", left: 90, right: 90, top: 640 }}><QCard q={QS[n].q} t={t} /></div>
    </Stage>
  );
};

/* Proof visuals for each answer */
const Proof: React.FC<{ n: number; t: number }> = ({ n, t }) => {
  const card: React.CSSProperties = { background: "#f7f3ea", borderRadius: 28, padding: 38, boxShadow: "0 50px 100px rgba(0,0,0,0.55)" };
  const step = (s: string, i: number, gold = false) => (
    <div key={s} style={{ display: "flex", alignItems: "center", gap: 18, padding: "14px 0" }}><Tick p={seg(t, 0.6 + i * 0.6, 0.4)} size={56} color={gold ? C.gold : C.ok} /><span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, color: C.ink }}>{s}</span></div>
  );
  if (n === 0) return <div style={card}><div style={{ fontFamily: SERIF, fontSize: 46, color: C.ink, marginBottom: 10 }}>Refundable caution deposit</div>{step("Itemised before you request", 0)}{step("Held separately", 1)}{step("Returned after the check-out inspection", 2, true)}</div>;
  if (n === 1) {
    const open = t > 2.2;
    return (
      <div style={card}>
        <div style={{ display: "inline-block", background: open ? C.ok : C.ink, color: "#fff", borderRadius: 999, padding: "10px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 26 }}>{open ? "Unlocked · stay confirmed" : "Locked until confirmed"}</div>
        {["Exact address", "Directions"].map((k, i) => <div key={k} style={{ marginTop: 22 }}><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 26, color: C.muted }}>{k}</div><div style={{ marginTop: 8, height: 40, width: `${80 - i * 15}%`, borderRadius: 10, background: open ? "#f1e7cf" : C.ink }} /></div>)}
        <div style={{ marginTop: 22, fontFamily: SANS, fontWeight: 700, fontSize: 26, color: C.muted }}>Gate code</div>
        <div style={{ marginTop: 10, display: "flex", gap: 12 }}>{"4819".split("").map((d, i) => <div key={i} style={{ width: 84, height: 100, borderRadius: 14, background: open ? GOLD : C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 56, color: C.ink }}>{t > 2.4 + i * 0.15 ? d : ""}</div>)}</div>
      </div>
    );
  }
  if (n === 2) {
    const cur = t < 1.4 ? 0 : t < 2.6 ? 1 : 2;
    return (
      <div style={card}>
        <div style={{ display: "flex", gap: 14 }}>{["NGN ₦", "USD $", "GBP £"].map((c, i) => <div key={c} style={{ flex: 1, textAlign: "center", padding: "24px 0", borderRadius: 18, background: i === cur ? C.ink : "#ebe5d8", color: i === cur ? C.paper : C.ink, fontFamily: SANS, fontWeight: 800, fontSize: 36 }}>{c}</div>)}</div>
        <div style={{ marginTop: 28, display: "flex", justifyContent: "space-between", fontFamily: SANS, fontSize: 32, color: C.ink }}><span>Shown while you browse</span><b>{["NGN", "USD", "GBP"][cur]}</b></div>
        <div style={{ marginTop: 18, paddingTop: 18, borderTop: `2px dashed ${C.line}`, display: "flex", justifyContent: "space-between", fontFamily: SANS, fontSize: 32, color: C.ink, opacity: ease(t, 3.0, 0.4) }}><span>Charged through Paystack</span><b style={{ color: C.ok }}>Naira</b></div>
      </div>
    );
  }
  const declined = t > 0.6;
  return (
    <div style={card}>
      <div style={{ fontFamily: SERIF, fontSize: 46, color: C.ink }}>Your request</div>
      <div style={{ marginTop: 18, display: "inline-block", background: declined ? "#ebe5d8" : C.ink, color: declined ? C.ink : "#fff", borderRadius: 999, padding: "10px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 26 }}>{declined ? "Not available this time" : "Waiting for the host"}</div>
      <div style={{ marginTop: 26, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: SANS, fontSize: 32, color: C.ink, opacity: ease(t, 1.2, 0.4) }}><span>Charged</span><span style={{ fontFamily: SERIF, fontSize: 90, color: C.ok }}>₦0</span></div>
      <div style={{ marginTop: 18, background: C.ink, color: C.paper, borderRadius: 16, padding: "22px 0", textAlign: "center", fontFamily: SANS, fontWeight: 800, fontSize: 32, opacity: ease(t, 2.2, 0.4) }}>Request another stay</div>
    </div>
  );
};

const Answer: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  const slide = seg(t, 0.4, 0.8, E.out);
  return (
    <Stage spot={[50, 55]}>
      <div style={{ position: "absolute", left: 90, right: 90, top: 140, opacity: 0.85 }}><QCard q={QS[n].q} t={5} small /></div>
      <div style={{ position: "absolute", left: 90, top: 470, display: "inline-block", background: GOLD, color: C.ink, borderRadius: 999, padding: "10px 26px", fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: "0.12em", opacity: ease(t, 0.1, 0.3) }}>HAMLET</div>
      <Reveal text={QS[n].a} at={0.2} top={560} size={84} align="left" left={90} right={90} stagger={0.05} />
      <div style={{ position: "absolute", left: 110, right: 110, top: 860, perspective: 2000 }}>
        <div style={{ transform: `translateY(${(1 - slide) * 240}px) rotateX(${(1 - slide) * 25 + 3 + Math.sin(t * 0.6)}deg)`, opacity: slide }}><Proof n={n} t={t} /></div>
      </div>
      {n === 2 && <div style={{ position: "absolute", left: 90, right: 90, bottom: 120, textAlign: "center", fontFamily: SANS, fontSize: 24, color: "rgba(236,233,225,0.65)" }}>Prices in USD/GBP are a guide; your bank may add its own card fee.</div>}
    </Stage>
  );
};

export const QAFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [{ at: 0.05, name: "glass", vol: 0.25 }];
  [1, 3, 5, 7].forEach((i) => sfx.push({ at: at(i, 0.05), name: "notify", vol: 0.35 }));
  [2, 4, 6, 8].forEach((i) => sfx.push({ at: at(i, 0.4), name: "swoosh", vol: 0.25 }));
  sfx.push({ at: at(4, 2.2), name: "lock", vol: 0.45 }, { at: at(6, 1.4), name: "tap", vol: 0.3 }, { at: at(6, 2.6), name: "tap", vol: 0.3 }, { at: at(8, 1.2), name: "chime", vol: 0.3 });
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>
        {[<Intro />, ...[0, 1, 2, 3].flatMap((n) => [<Question key={`q${n}`} n={n} />, <Answer key={`a${n}`} n={n} />]),
          <FilmEnd a="Got a question?" b="Ask us." cta={<GoldButton>Find your stay · hamlet.rest</GoldButton>} fine="Drop your question in the comments. We answer them." />]}
      </Beats>
      <Captions vid={VID} until={L[9].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
