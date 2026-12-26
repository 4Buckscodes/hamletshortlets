import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Tick } from "../explain/ui";
import { C, GOLD, Reveal, SANS, SERIF, ease } from "./kit";
import { E, seg } from "../anim";

const VID = "filmChecklist";
const PAPER = "#f4f1ea";

const QS = [
  { q: "Has anyone actually visited it?", a: "Look for the badge." },
  { q: "Do you pay before the host confirms?", a: "Request first. Pay on yes." },
  { q: "Is the full price shown before you request?", a: "Full price, up front." },
  { q: "Is the caution deposit refundable, and written down?", a: "Itemised. Held. Returned." },
  { q: "Will you get the address and directions in writing?", a: "Unlocked on confirmation." },
];

const LightStage: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 70% 50% at 50% 40%, rgba(226,190,110,0.22), transparent 70%)" }} />
      {children}
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.06, mixBlendMode: "multiply", pointerEvents: "none" }}>
        <filter id={`lg${frame % 4}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={frame % 24} /></filter>
        <rect width="1080" height="1920" filter={`url(#lg${frame % 4})`} />
      </svg>
    </AbsoluteFill>
  );
};

/* Progress rail: five boxes, ticked as answers land */
const Rail: React.FC<{ done: number; active: number; tickAt?: number }> = ({ done, active, tickAt }) => {
  const t = useSec();
  return (
    <div style={{ position: "absolute", left: 90, right: 90, top: 110, display: "flex", gap: 16 }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const ticked = i < done || (i === active && tickAt !== undefined && t >= tickAt);
        const p = i === active && tickAt !== undefined ? seg(t, tickAt, 0.35) : ticked ? 1 : 0;
        return (
          <div key={i} style={{ flex: 1, height: 74, borderRadius: 16, border: `3px solid ${i === active ? C.ink : "rgba(14,31,59,0.18)"}`, background: ticked ? C.ok : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 800, fontSize: 30, color: ticked ? "#fff" : C.ink }}>
            {ticked ? <svg width={40} height={40} viewBox="0 0 40 40"><path d="M8 21 L17 30 L33 11" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={40} strokeDashoffset={40 * (1 - p)} /></svg> : i + 1}
          </div>
        );
      })}
    </div>
  );
};

const Title = () => {
  const t = useSec();
  return (
    <LightStage>
      <div style={{ position: "absolute", left: 0, right: 0, top: 360, textAlign: "center", fontFamily: SERIF, fontSize: 420, lineHeight: 1, color: C.ink, opacity: ease(t, 0, 0.7), filter: `blur(${(1 - ease(t, 0, 0.7)) * 16}px)` }}>5</div>
      <Reveal text="things to check" at={0.5} top={830} size={100} color={C.ink} />
      <Reveal text="before you *book." at={0.9} top={940} size={100} color={C.ink} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1140, textAlign: "center", fontFamily: SANS, fontWeight: 700, fontSize: 36, color: C.gold, opacity: ease(t, 1.6, 0.5) }}>Any shortlet in Lagos</div>
    </LightStage>
  );
};

const Question: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  return (
    <LightStage>
      <Rail done={n} active={n} />
      <div style={{ position: "absolute", left: 80, top: 330, fontFamily: SERIF, fontSize: 380, lineHeight: 1, color: "transparent", WebkitTextStroke: `4px ${C.ink}`, opacity: ease(t, 0, 0.5) * 0.9 }}>{n + 1}</div>
      <Reveal text={QS[n].q} at={0.1} top={800} size={96} align="left" left={80} right={80} color={C.ink} stagger={0.05} />
      <div style={{ position: "absolute", right: 90, top: 420, width: 200, height: 200, borderRadius: 34, border: `6px solid ${C.ink}`, opacity: ease(t, 0.3, 0.4) }} />
    </LightStage>
  );
};

const Proof: React.FC<{ n: number; t: number }> = ({ n, t }) => {
  const card: React.CSSProperties = { background: C.ink, borderRadius: 30, padding: 40, color: C.paper, boxShadow: "0 50px 100px rgba(14,31,59,0.35)" };
  const row = (k: string, v: string, hi = false, i = 0) => (
    <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "22px 0", borderTop: i ? "2px solid rgba(255,255,255,0.12)" : "none", opacity: ease(t, 0.5 + i * 0.35, 0.4) }}>
      <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34 }}>{k}</span>
      <span style={{ fontFamily: hi ? SERIF : SANS, fontSize: hi ? 64 : 30, color: hi ? "#7fd4a0" : GOLD, fontWeight: hi ? 400 : 700 }}>{v}</span>
    </div>
  );
  if (n === 0) return (
    <div style={{ ...card, padding: 0, overflow: "hidden" }}>
      <div style={{ height: 380 }}><Img src={staticFile("img/hero-sample-bedroom.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
      <div style={{ padding: "16px 40px 30px" }}>{["Photos match the home", "Backup power checked", "Address confirmed"].map((s, i) => <div key={s} style={{ display: "flex", alignItems: "center", gap: 18, padding: "12px 0" }}><Tick p={seg(t, 0.6 + i * 0.45, 0.4)} size={52} /><span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34 }}>{s}</span></div>)}</div>
    </div>
  );
  if (n === 1) return (
    <div style={{ ...card, textAlign: "center" }}>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: "rgba(236,233,225,0.75)" }}>Request sent · charged now</div>
      <div style={{ fontFamily: SERIF, fontSize: 210, color: "#7fd4a0", lineHeight: 1.05 }}>₦0</div>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30 }}>The host says yes → you pay through HAMLET</div>
    </div>
  );
  if (n === 2) return <div style={card}>{row("Nightly price", "Fee included", false, 0)}{row("Cleaning", "Its own line", false, 1)}{row("Added at checkout", "₦0", true, 2)}</div>;
  if (n === 3) return (
    <div style={card}>
      <div style={{ fontFamily: SERIF, fontSize: 48, marginBottom: 20 }}>Refundable caution deposit</div>
      {["Itemised before you request", "Held separately", "Returned after the check-out inspection"].map((s, i) => <div key={s} style={{ display: "flex", alignItems: "center", gap: 18, padding: "14px 0" }}><Tick p={seg(t, 0.6 + i * 0.5, 0.4)} size={52} color={i === 2 ? C.gold : C.ok} /><span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 32 }}>{s}</span></div>)}
    </div>
  );
  return (
    <div style={card}>
      <div style={{ display: "inline-block", background: C.ok, borderRadius: 999, padding: "10px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 26 }}>Unlocked · stay confirmed</div>
      {row("Exact address", "In your account", false, 1)}{row("Directions", "Arrival guide", false, 2)}
      <div style={{ marginTop: 14, display: "flex", gap: 12, opacity: ease(t, 1.4, 0.4) }}>{"4819".split("").map((d, i) => <div key={i} style={{ width: 84, height: 100, borderRadius: 14, background: GOLD, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 56, color: C.ink }}>{d}</div>)}</div>
    </div>
  );
};

const Answer: React.FC<{ n: number }> = ({ n }) => {
  const t = useSec();
  const slide = seg(t, 0.3, 0.8, E.out);
  return (
    <LightStage>
      <Rail done={n} active={n} tickAt={0.15} />
      <div style={{ position: "absolute", left: 80, top: 270, display: "inline-block", background: C.ok, color: "#fff", borderRadius: 999, padding: "10px 26px", fontFamily: SANS, fontWeight: 800, fontSize: 30, letterSpacing: "0.1em", opacity: ease(t, 0.1, 0.3) }}>ON HAMLET</div>
      <Reveal text={QS[n].a} at={0.2} top={360} size={96} align="left" left={80} right={80} color={C.ink} stagger={0.06} />
      <div style={{ position: "absolute", left: 110, right: 110, top: 700, perspective: 2000 }}>
        <div style={{ transform: `translateY(${(1 - slide) * 260}px) rotateX(${(1 - slide) * 25 + 3 + Math.sin(t * 0.6)}deg)`, opacity: slide }}>
          <Proof n={n} t={t} />
        </div>
      </div>
    </LightStage>
  );
};

const End = () => {
  const t = useSec();
  return (
    <LightStage>
      <Rail done={5} active={-1} />
      <Reveal text="Save this." at={0.1} top={560} size={130} color={C.ink} />
      <Reveal text="Book Lagos the *safe *way." at={0.6} top={720} size={96} color={C.ink} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1000, display: "flex", justifyContent: "center", opacity: ease(t, 1.2, 0.5) }}>
        <div style={{ background: C.ink, color: C.paper, borderRadius: 999, padding: "30px 60px", fontFamily: SANS, fontWeight: 800, fontSize: 44 }}>Find your stay · hamlet.rest</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1300, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: ease(t, 1.6, 0.5) }}>
        <svg width={70} height={70} viewBox="0 0 64 64"><path d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z" fill={C.ink} /><path d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z" fill={C.ink} /><path d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z" fill={C.gold} /></svg>
        <span style={{ fontFamily: SERIF, fontSize: 60, fontWeight: 480, letterSpacing: ".03em", color: C.ink }}>HAMLET.</span>
      </div>
    </LightStage>
  );
};

export const ChecklistFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [{ at: 0.05, name: "glass", vol: 0.25 }];
  [1, 3, 5, 7, 9].forEach((i) => sfx.push({ at: at(i, 0.05), name: "page", vol: 0.3 }));
  [2, 4, 6, 8, 10].forEach((i) => { sfx.push({ at: at(i, 0.15), name: "tap", vol: 0.45 }); sfx.push({ at: at(i, 0.35), name: "swoosh", vol: 0.2 }); });
  sfx.push({ at: at(11), name: "chime", vol: 0.35 });
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <Beats vid={VID}>
        {[<Title />, ...[0, 1, 2, 3, 4].flatMap((n) => [<Question key={`q${n}`} n={n} />, <Answer key={`a${n}`} n={n} />]), <End />]}
      </Beats>
      <Captions vid={VID} until={L[11].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
