import React from "react";
import { AbsoluteFill } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { C, Counter, FilmEnd, GOLD, GoldButton, NIGHT, Reveal, SANS, SERIF, Stage, Stamp, ease } from "./kit";
import { E, seg } from "../anim";

const VID = "filmMoney";

/* ---------- isometric blocks (SVG) ---------- */
const S = 64, CX = 540, CY = 1150;
const P = (x: number, y: number, z: number) => [CX + (x - y) * 0.866 * S, CY + (x + y) * 0.5 * S - z * S];
const poly = (pts: number[][]) => pts.map((p) => p.join(",")).join(" ");

const IsoBox: React.FC<{ x?: number; y?: number; z: number; w?: number; d?: number; h: number; top: string; left: string; right: string; glow?: number; outline?: string }> = ({ x = -2, y = -2, z, w = 4, d = 4, h, top, left, right, glow = 0, outline }) => {
  if (h <= 0.001) return null;
  const zt = z + h;
  const T = [P(x, y, zt), P(x + w, y, zt), P(x + w, y + d, zt), P(x, y + d, zt)];
  const Lf = [P(x, y + d, zt), P(x + w, y + d, zt), P(x + w, y + d, z), P(x, y + d, z)];
  const R = [P(x + w, y, zt), P(x + w, y + d, zt), P(x + w, y + d, z), P(x + w, y, z)];
  return (
    <g style={{ filter: glow ? `drop-shadow(0 0 ${30 * glow}px rgba(226,190,110,${0.7 * glow}))` : undefined }}>
      <polygon points={poly(Lf)} fill={left} stroke={outline} strokeWidth={outline ? 3 : 0} />
      <polygon points={poly(R)} fill={right} stroke={outline} strokeWidth={outline ? 3 : 0} />
      <polygon points={poly(T)} fill={top} stroke={outline} strokeWidth={outline ? 3 : 0} />
    </g>
  );
};

const INK = { top: "#2a3c63", left: "#13213d", right: "#0b162c" };
const GLD = { top: "#f1d592", left: "#c9a24a", right: "#a37f2f" };
const OWNER_H = 5, FEE_H = 1;

const Blocks: React.FC<{ phase: 2 | 3 | 4 | 5 }> = ({ phase }) => {
  const t = useSec();
  const ownerH = phase === 2 ? OWNER_H * seg(t, 0.3, 1.6, E.out) : OWNER_H;
  const feeDrop = phase === 4 ? seg(t, 0.6, 1.1, E.out) : phase === 5 ? 1 : 0;
  const breathe = 1 + Math.sin(t * 0.6) * 0.008;
  const shadow = P(0, 0, 0);
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, scale: String(breathe) }}>
      <ellipse cx={shadow[0]} cy={shadow[1] + 40} rx={360} ry={130} fill="rgba(0,0,0,0.55)" style={{ filter: "blur(30px)" }} />
      <IsoBox z={0} h={ownerH} {...INK} outline={phase === 3 ? GOLD : undefined} glow={phase === 3 ? ease(t, 0.4, 0.8) * 0.6 : 0} />
      {feeDrop > 0 && <IsoBox z={OWNER_H + (1 - feeDrop) * 4} h={FEE_H} {...GLD} glow={phase === 5 ? 0.4 + 0.3 * Math.sin(t * 3) : 0.2} />}
    </svg>
  );
};

const Label: React.FC<{ x: number; y: number; at: number; title: string; sub?: string; color?: string; align?: "left" | "right" }> = ({ x, y, at, title, sub, color = C.paper, align = "left" }) => {
  const t = useSec();
  const p = ease(t, at, 0.6);
  return (
    <div style={{ position: "absolute", left: align === "left" ? x : undefined, right: align === "right" ? 1080 - x : undefined, top: y, textAlign: align, opacity: p, filter: `blur(${(1 - p) * 8}px)`, translate: `0 ${(1 - p) * 14}px` }}>
      <div style={{ fontFamily: SERIF, fontSize: 76, color, letterSpacing: "-0.03em", lineHeight: 1 }}>{title}</div>
      {sub && <div style={{ marginTop: 10, fontFamily: SANS, fontWeight: 600, fontSize: 30, color: "rgba(236,233,225,0.8)" }}>{sub}</div>}
    </div>
  );
};

/* 0 · the total */
const Total = () => (
  <Stage spot={[50, 45]}>
    <Stamp at={0} top={560}>ONE STAY · LAGOS</Stamp>
    <div style={{ position: "absolute", left: 0, right: 0, top: 650, textAlign: "center" }}><Counter to={240000} at={0.2} dur={2.4} size={190} /></div>
    <Reveal text="paid by the guest." at={1.6} top={900} size={64} serif={false} weight={600} color="rgba(236,233,225,0.85)" />
  </Stage>
);

/* 1 · split */
const Split = () => {
  const t = useSec();
  const p = seg(t, 0.6, 1.2, E.inOut);
  return (
    <Stage spot={[50, 45]}>
      <Reveal text="Where every *naira *goes." at={0.05} top={300} size={92} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 760 - p * 120, textAlign: "center", fontFamily: SERIF, fontSize: 150, letterSpacing: "-0.04em", color: C.paper }}>₦200,000</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 760 + p * 140, textAlign: "center", fontFamily: SERIF, fontSize: 150, letterSpacing: "-0.04em", color: GOLD, opacity: p }}>+ ₦40,000</div>
    </Stage>
  );
};

/* 2–5 · blocks */
const Owner = () => (
  <Stage spot={[50, 55]}>
    <Blocks phase={2} />
    <Label x={80} y={260} at={0.6} title="₦200,000" sub="The owner's agreed rate" />
  </Stage>
);
const Whole = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 55]}>
      <Blocks phase={3} />
      <Label x={80} y={260} at={-1} title="₦200,000" sub="The owner's agreed rate" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, display: "flex", justifyContent: "center", opacity: ease(t, 0.5, 0.4), scale: String(1.3 - 0.3 * ease(t, 0.5, 0.4, )) }}>
        <div style={{ border: `5px solid ${GOLD}`, color: GOLD, borderRadius: 14, padding: "14px 34px", fontFamily: SANS, fontWeight: 800, fontSize: 48, letterSpacing: "0.12em", rotate: "-6deg" }}>UNTOUCHED</div>
      </div>
    </Stage>
  );
};
const Fee = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 50]}>
      <Blocks phase={4} />
      <Label x={80} y={200} at={-1} title="₦200,000" sub="Owner's rate" />
      <Label x={1000} y={200} at={0.8} title="+ ₦40,000" sub="Guest service fee, on top" color={GOLD} align="right" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1480, display: "flex", justifyContent: "center", opacity: ease(t, 3.4, 0.6) }}>
        <div style={{ background: "rgba(255,255,255,0.08)", border: "2px solid rgba(226,190,110,0.5)", borderRadius: 22, padding: "22px 34px", fontFamily: SANS, fontSize: 36, color: C.paper }}>Guest sees <b style={{ color: GOLD }}>₦240,000</b> · fee already included</div>
      </div>
    </Stage>
  );
};
const Pays = () => {
  const t = useSec();
  const items = ["Closing agent", "Eligible referrer", "Payment reserve", "HAMLET"];
  const top = P(0, 0, OWNER_H + FEE_H);
  return (
    <Stage spot={[50, 50]}>
      <Blocks phase={5} />
      <Reveal text="What the *fee *pays for" at={0.05} top={190} size={80} />
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        {items.map((_, i) => {
          const tx = [190, 890, 160, 920][i], ty = [470, 470, 640, 640][i];
          const p = seg(t, 0.8 + i * 0.6, 0.6, E.out);
          return <line key={i} x1={top[0]} y1={top[1]} x2={top[0] + (tx - top[0]) * p} y2={top[1] + (ty - top[1]) * p} stroke={GOLD} strokeWidth={3} strokeDasharray="8 8" />;
        })}
      </svg>
      {items.map((s, i) => {
        const tx = [190, 890, 160, 920][i], ty = [470, 470, 640, 640][i];
        const p = ease(t, 1.2 + i * 0.6, 0.5);
        return <div key={s} style={{ position: "absolute", left: tx, top: ty, translate: "-50% -50%", opacity: p, scale: String(0.8 + 0.2 * p), background: "#0d1a33", border: `2px solid ${GOLD}`, borderRadius: 999, padding: "16px 28px", fontFamily: SANS, fontWeight: 700, fontSize: 32, color: C.paper, whiteSpace: "nowrap" }}>{s}</div>;
      })}
    </Stage>
  );
};

/* 6–8 · the receipt */
const Receipt: React.FC<{ phase: 6 | 7 | 8 }> = ({ phase }) => {
  const t = useSec();
  const rows: [string, string, number][] = [["Stay", "₦240,000 · fee included", 6], ["Cleaning", "Its own line", 6], ["Caution deposit", "Refundable · held separately", 7], ["Added at checkout", "₦0", 8]];
  const tilt = 14 - 6 * ease(t, 0, 2);
  return (
    <Stage spot={[50, 48]}>
      <div style={{ position: "absolute", left: 90, right: 90, top: 470, perspective: 2000 }}>
        <div style={{ transformOrigin: "50% 50%", transform: `rotateX(${tilt}deg) rotateZ(${-1 + Math.sin(t * 0.5) * 0.6}deg)`, background: "#f7f3ea", borderRadius: 26, padding: "50px 50px 40px", boxShadow: "0 60px 120px rgba(0,0,0,0.6)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <span style={{ fontFamily: SERIF, fontSize: 52, color: C.ink }}>Your stay</span>
            <span style={{ fontFamily: "monospace", fontSize: 24, color: C.muted }}>EXAMPLE</span>
          </div>
          {rows.map(([k, v, ph], i) => {
            const visible = phase >= ph;
            const focus = ph === phase;
            const p = phase === ph ? ease(t, 0.2 + (i % 2) * 0.3, 0.5) : visible ? 1 : 0;
            const last = i === 3;
            return (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "30px 0", borderTop: `2px dashed ${C.line}`, opacity: visible ? 0.35 + 0.65 * (focus || phase === 8 ? p : 0.6) : 0.12 }}>
                <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: C.ink }}>{k}</span>
                <span style={{ fontFamily: last ? SERIF : SANS, fontWeight: last ? 400 : 600, fontSize: last ? 64 : 32, color: last ? C.ok : C.ink, background: focus && !last ? "rgba(226,190,110,0.28)" : undefined, padding: "6px 12px", borderRadius: 8 }}>{v}</span>
              </div>
            );
          })}
          {phase >= 7 && (
            <div style={{ marginTop: 10, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: C.ok, opacity: phase === 7 ? ease(t, 2.6, 0.5) : 1 }}>✓ Deposit returned after the check-out inspection</div>
          )}
        </div>
      </div>
      {phase === 8 && <Reveal text="Nothing *hidden." at={1.2} top={1380} size={110} />}
    </Stage>
  );
};

export const MoneyFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [
    { at: at(1, 0.6), name: "swoosh", vol: 0.35 },
    { at: at(3, 0.5), name: "stamp", vol: 0.5 },
    { at: at(4, 1.6), name: "land", vol: 0.55 }, { at: at(4, 3.4), name: "glass", vol: 0.25 },
    ...[0, 1, 2, 3].map((i) => ({ at: at(5, 1.2 + i * 0.6), name: "tap", vol: 0.3 })),
    { at: at(6, 0.2), name: "page", vol: 0.35 }, { at: at(7, 2.6), name: "chime", vol: 0.3 },
    { at: at(8, 1.2), name: "glass", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>
        {[<Total />, <Split />, <Owner />, <Whole />, <Fee />, <Pays />, <Receipt phase={6} />, <Receipt phase={7} />, <Receipt phase={8} />,
          <FilmEnd a="One price." b="Every naira explained." cta={<div style={{ display: "flex", gap: 20 }}><GoldButton>List your property</GoldButton><div style={{ border: `3px solid ${GOLD}`, color: GOLD, borderRadius: 999, padding: "27px 50px", fontFamily: SANS, fontWeight: 800, fontSize: 44 }}>Find your stay</div></div>} fine="Example stay from HAMLET's published pricing. hamlet.rest" />]}
      </Beats>
      <Captions vid={VID} until={L[9].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
