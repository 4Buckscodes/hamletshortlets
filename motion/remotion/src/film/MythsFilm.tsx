import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Tick } from "../explain/ui";
import { C, FilmEnd, GOLD, GoldButton, NIGHT, Reveal, SANS, SERIF, Stage, ease } from "./kit";
import { E, seg } from "../anim";

const VID = "filmMyths";
const RED = "#d9604f";

const MYTHS = [
  { myth: "You have to pay before anything is confirmed.", fact: "Request first. Pay once it's a yes." },
  { myth: "The photos are never the real flat.", fact: "Visited before it goes live." },
  { myth: "The real price shows up at checkout.", fact: "Nothing added at checkout." },
  { myth: "Owners lose a cut to agents.", fact: "Commission comes from HAMLET's fee." },
  { myth: "You'll be lost when you land at night.", fact: "Your arrival guide unlocks on confirmation." },
];

/* Intro */
const Intro = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 42]}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 360, textAlign: "center", fontFamily: SERIF, fontSize: 560, lineHeight: 1, color: GOLD, opacity: ease(t, 0, 0.8), filter: `blur(${(1 - ease(t, 0, 0.8)) * 20}px)`, scale: String(1.1 - 0.1 * ease(t, 0, 2)) }}>5</div>
      <Reveal text="myths about booking a" at={0.7} top={1000} size={84} />
      <Reveal text="*shortlet *in *Lagos." at={1.1} top={1090} size={84} />
      <div style={{ position: "absolute", left: 340, right: 340, top: 1260, display: "flex", gap: 14 }}>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} style={{ flex: 1, height: 10, borderRadius: 5, background: GOLD, opacity: ease(t, 1.6 + i * 0.12, 0.3) }} />)}
      </div>
    </Stage>
  );
};

/* Fact visuals */
const Visual: React.FC<{ n: number; t: number }> = ({ n, t }) => {
  const card: React.CSSProperties = { background: "#f7f3ea", borderRadius: 26, padding: 40, boxShadow: "0 50px 100px rgba(0,0,0,0.55)" };
  if (n === 0) return (
    <div style={{ ...card, textAlign: "center" }}>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: C.muted }}>Request sent · charged now</div>
      <div style={{ fontFamily: SERIF, fontSize: 200, color: C.ok, lineHeight: 1.05 }}>₦0</div>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: C.ink }}>Pay within 48 hours, only after the host says yes</div>
    </div>
  );
  if (n === 1) return (
    <div style={{ ...card, padding: 0, overflow: "hidden" }}>
      <div style={{ height: 420 }}><Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
      <div style={{ padding: "20px 36px 30px" }}>
        {["Photos match the home", "Backup power checked", "Address confirmed"].map((s, i) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 18, padding: "12px 0" }}><Tick p={seg(t, 0.6 + i * 0.5, 0.4)} size={54} /><span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, color: C.ink }}>{s}</span></div>
        ))}
      </div>
    </div>
  );
  if (n === 2) return (
    <div style={card}>
      {[["Nightly price", "Includes our fee"], ["Cleaning", "Its own line"], ["Caution deposit", "Refundable"], ["Added at checkout", "₦0"]].map(([k, v], i) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "24px 0", borderTop: i ? `2px dashed ${C.line}` : "none" }}>
          <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, color: C.ink }}>{k}</span>
          <span style={{ fontFamily: i === 3 ? SERIF : SANS, fontSize: i === 3 ? 70 : 30, fontWeight: i === 3 ? 400 : 600, color: i === 3 ? C.ok : C.muted }}>{v}</span>
        </div>
      ))}
    </div>
  );
  if (n === 3) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ background: GOLD, borderRadius: 22, padding: "30px 36px", display: "flex", justifyContent: "space-between", alignItems: "center", boxShadow: "0 30px 60px rgba(0,0,0,0.45)" }}>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 36, color: C.ink }}>HAMLET's fee</span>
        <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: C.ink, background: "#fff", borderRadius: 999, padding: "10px 22px", opacity: ease(t, 0.8, 0.5) }}>→ agent commission</span>
      </div>
      <div style={{ background: "#13213d", border: `3px solid ${GOLD}`, borderRadius: 22, height: 300, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: "0 50px 100px rgba(0,0,0,0.55)" }}>
        <span style={{ fontFamily: SERIF, fontSize: 64, color: C.paper }}>Owner's rate</span>
        <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 34, color: GOLD, marginTop: 10, letterSpacing: "0.1em" }}>STAYS WHOLE</span>
      </div>
    </div>
  );
  return (
    <div style={card}>
      <div style={{ display: "inline-block", background: C.ok, color: "#fff", borderRadius: 999, padding: "10px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 28 }}>Unlocked · stay confirmed</div>
      {[["Exact address", "Shown in your account"], ["Directions", "Step by step"]].map(([k, v]) => (
        <div key={k} style={{ marginTop: 26 }}><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 26, color: C.muted }}>{k}</div><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, color: C.ink, marginTop: 6 }}>{v}</div></div>
      ))}
      <div style={{ marginTop: 26, fontFamily: SANS, fontWeight: 700, fontSize: 26, color: C.muted }}>Gate code</div>
      <div style={{ marginTop: 10, display: "flex", gap: 12 }}>{"4819".split("").map((d, i) => <div key={i} style={{ width: 86, height: 104, borderRadius: 14, background: GOLD, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 60, color: C.ink, opacity: ease(t, 0.6 + i * 0.15, 0.3) }}>{d}</div>)}</div>
    </div>
  );
};

/* Myth / fact */
const Myth: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  const L = lines(VID)[1 + n * 2];
  const strike = seg(t, L.dur - 0.5, 0.45, E.inOut);
  return (
    <Stage light="rgba(217,96,79,0.14)" spot={[50, 40]}>
      <div style={{ position: "absolute", left: 90, top: 330, fontFamily: SERIF, fontSize: 200, color: "transparent", WebkitTextStroke: `3px ${RED}`, opacity: ease(t, 0, 0.5) }}>0{n + 1}</div>
      <div style={{ position: "absolute", left: 90, top: 600, display: "inline-block", background: RED, color: "#fff", borderRadius: 999, padding: "12px 30px", fontFamily: SANS, fontWeight: 800, fontSize: 34, letterSpacing: "0.14em", opacity: ease(t, 0.1, 0.4) }}>MYTH</div>
      <div style={{ position: "absolute", left: 90, right: 90, top: 720 }}>
        <Reveal text={MYTHS[n].myth} at={0.15} top={0} size={92} align="left" left={0} right={0} stagger={0.05} />
        <div style={{ position: "absolute", left: 0, top: 110, width: `${strike * 100}%`, height: 10, background: RED, borderRadius: 5, rotate: "-2deg" }} />
      </div>
    </Stage>
  );
};

const Fact: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  const flip = seg(t, 0, 0.7, E.out);
  return (
    <Stage spot={[50, 55]}>
      <div style={{ position: "absolute", left: 90, top: 230, display: "inline-block", background: GOLD, color: C.ink, borderRadius: 999, padding: "12px 30px", fontFamily: SANS, fontWeight: 800, fontSize: 34, letterSpacing: "0.14em", opacity: ease(t, 0.1, 0.4) }}>FACT</div>
      <Reveal text={MYTHS[n].fact} at={0.2} top={330} size={90} align="left" left={90} right={90} stagger={0.05} />
      <div style={{ position: "absolute", left: 120, right: 120, top: 720, perspective: 2200 }}>
        <div style={{ transform: `rotateY(${(1 - flip) * 80}deg) rotateX(${4 + Math.sin(t * 0.6) * 2}deg)`, transformOrigin: "left center", opacity: flip }}>
          <Visual n={n} t={t} />
        </div>
      </div>
    </Stage>
  );
};

export const MythsFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [{ at: 0.05, name: "glass", vol: 0.3 }];
  [1, 3, 5, 7, 9].forEach((i) => sfx.push({ at: at(i, L[i].dur - 0.45), name: "swoosh", vol: 0.3 }));
  [2, 4, 6, 8, 10].forEach((i) => sfx.push({ at: at(i, 0.05), name: "page", vol: 0.4 }));
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>
        {[<Intro />, ...[0, 1, 2, 3, 4].flatMap((n) => [<Myth key={`m${n}`} n={n} />, <Fact key={`f${n}`} n={n} />]),
          <FilmEnd a="Five myths." b="One HAMLET." cta={<GoldButton>Find your stay · hamlet.rest</GoldButton>} fine="Verified Lagos stays. Request first, pay once the host says yes." />]}
      </Beats>
      <Captions vid={VID} until={L[11].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
