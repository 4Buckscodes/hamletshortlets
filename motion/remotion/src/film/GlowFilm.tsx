import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Badge, Btn, Tick, caret, typed } from "../explain/ui";
import { C, Device3D, FilmEnd, GOLD, GoldButton, NIGHT, Reveal, SANS, SERIF, Stage, ease, sway } from "./kit";
import { E, seg } from "../anim";

const VID = "filmGlow";
const BRIEF = "2-bedroom apartment in Lekki Phase 1 with 2 bathrooms, inverter backup, Wi-Fi and parking. Sleeps 4. ₦150,000 a night.";

/* ---------- chaos cloud ---------- */
type Bit = { kind: "voice" | "photo" | "text"; x: number; y: number; z: number; r: number; v?: string; src?: string };
const BITS: Bit[] = [
  { kind: "voice", x: 120, y: 380, z: -200, r: -8, v: "0:47" },
  { kind: "photo", x: 620, y: 300, z: 0, r: 84, src: "hero-sample-kitchen.jpg" },
  { kind: "text", x: 560, y: 720, z: 120, r: 6, v: "how much again??" },
  { kind: "voice", x: 90, y: 860, z: 60, r: 5, v: "1:12" },
  { kind: "photo", x: 140, y: 1180, z: -120, r: -92, src: "bath-1.jpg" },
  { kind: "text", x: 600, y: 1080, z: -60, r: -5, v: "send the pics again pls" },
  { kind: "voice", x: 640, y: 1380, z: 160, r: 9, v: "2:03" },
  { kind: "text", x: 110, y: 1500, z: 100, r: -7, v: "is the gen working?" },
  { kind: "photo", x: 700, y: 520, z: -260, r: 178, src: "bed-2.jpg" },
];
const Wave = () => <div style={{ display: "flex", gap: 4, alignItems: "center" }}>{[...Array(18)].map((_, i) => <i key={i} style={{ width: 5, height: 8 + ((i * 37) % 26), background: "#3a7d5a", borderRadius: 3 }} />)}</div>;

const Chaos: React.FC<{ collapse?: boolean }> = ({ collapse }) => {
  const t = useSec();
  const c = collapse ? seg(t, 2.6, 1.4, E.inOut) : 0;
  return (
    <Stage light="rgba(217,96,79,0.10)">
      <div style={{ position: "absolute", inset: 0, perspective: 1400 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateX(${8 + Math.sin(t * 0.4) * 3}deg) rotateY(${-10 + t * 2}deg) translateZ(${t * 30}px)` }}>
          {BITS.map((b, i) => {
            const p = ease(t, 0.1 + i * 0.12, 0.5);
            const x = b.x + (440 - b.x) * c, y = b.y + (900 - b.y) * c;
            const common: React.CSSProperties = { position: "absolute", left: x, top: y, transform: `translateZ(${b.z * (1 - c)}px) rotate(${b.r * (1 - c)}deg) scale(${(0.7 + 0.3 * p) * (1 - c * 0.85)})`, opacity: p * (1 - c), boxShadow: "0 30px 60px rgba(0,0,0,0.5)" };
            if (b.kind === "photo") return <div key={i} style={{ ...common, width: 300, height: 220, borderRadius: 12, overflow: "hidden", border: "6px solid #fff" }}><Img src={staticFile(`img/${b.src}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>;
            if (b.kind === "voice") return <div key={i} style={{ ...common, background: "#d9fdd3", borderRadius: 24, padding: "18px 24px", display: "flex", alignItems: "center", gap: 14 }}><span style={{ fontSize: 30 }}>▶</span><Wave /><span style={{ fontFamily: SANS, fontSize: 24, color: "#3a5a48" }}>{b.v}</span></div>;
            return <div key={i} style={{ ...common, background: "#fff", borderRadius: 24, padding: "18px 26px", fontFamily: SANS, fontSize: 30, color: "#1b1b1b", whiteSpace: "nowrap" }}>{b.v}</div>;
          })}
        </div>
      </div>
    </Stage>
  );
};

const S0 = () => (
  <Stage light="rgba(217,96,79,0.10)">
    <Reveal text="How a lot of shortlets" at={0} top={760} size={96} />
    <Reveal text="get listed in *Lagos." at={0.5} top={870} size={96} />
  </Stage>
);
const S1 = () => <Chaos />;
const S2 = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Reveal text="Now, watch this." at={0.15} top={860} size={110} />
  </AbsoluteFill>
);

/* Brief typing (continuous across lines 3–4) */
const BriefPhone: React.FC<{ offset: number }> = ({ offset }) => {
  const T = useSec() + offset;
  const tapAt = 4.6;
  return (
    <Stage spot={[50, 50]}>
      <Device3D y={250} rx={4} ry={sway(T, -8, 3, 0.4)} screenBg="#fff" glow={T > tapAt ? 0.6 : 0}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "14px 0 6px" }}>
          <svg width={38} height={38} viewBox="0 0 64 64"><path d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z" fill={C.ink} /><path d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z" fill={C.ink} /><path d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z" fill={C.gold} /></svg>
          <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 30, color: C.ink }}>Meet Horatio</span>
        </div>
        <div style={{ fontFamily: SANS, fontSize: 22, color: C.muted, marginBottom: 18 }}>Your AI listing assistant</div>
        <div style={{ border: `3px solid ${GOLD}`, background: "#fbf7ec", borderRadius: 18, padding: 22, minHeight: 330, fontFamily: SANS, fontSize: 30, lineHeight: 1.45, color: C.ink }}>
          {typed(T, BRIEF, 0.4, 34)}<span style={{ color: C.gold }}>{caret(T, 0.4, BRIEF, 34)}</span>
        </div>
        <div style={{ marginTop: 24 }}>{T >= tapAt ? <Btn label="Horatio is preparing…" tone="gold" size={28} /> : <Btn label="Generate listing draft" size={28} />}</div>
      </Device3D>
    </Stage>
  );
};

/* Fields land exactly on their spoken words (line 5) */
const FIELDS: [string, string][] = [["Title", "2-bed in Lekki Phase 1"], ["Area", "Lekki Phase 1"], ["Rooms", "2 bed · 2 bath · sleeps 4"], ["Amenities", "Inverter backup · Wi-Fi · Parking"], ["Rate", "₦150,000 / night"]];
const Fields = () => {
  const t = useSec();
  const L = lines(VID)[5];
  const ws = (L.words ?? []).map((w) => w.s + 0.12);
  return (
    <Stage spot={[50, 50]}>
      <Device3D y={250} rx={4} ry={sway(t, 6, 2)} screenBg="#fff">
        <div style={{ fontFamily: SERIF, fontSize: 40, color: C.ink, margin: "14px 0 18px" }}>Listing draft</div>
        {FIELDS.map(([k, v], i) => {
          const at = ws[i] ?? 0.4 + i * 0.6;
          const p = seg(t, at, 0.25);
          const flash = p * (1 - seg(t, at + 0.5, 0.6));
          return (
            <div key={k} style={{ marginBottom: 16 }}>
              <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 22, color: C.muted, marginBottom: 6 }}>{k}</div>
              <div style={{ borderRadius: 12, padding: "14px 18px", minHeight: 62, fontFamily: SANS, fontSize: 28, color: C.ink, border: `3px solid ${flash > 0.1 ? GOLD : C.line}`, background: `rgba(226,190,110,${0.3 * flash})`, boxShadow: flash > 0.1 ? `0 0 ${40 * flash}px rgba(226,190,110,0.6)` : "none" }}>{p > 0 ? v : ""}</div>
            </div>
          );
        })}
      </Device3D>
    </Stage>
  );
};

const Missing = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 50]}>
      <Device3D y={250} rx={4} ry={sway(t, -6, 2)} screenBg="#fff">
        <div style={{ fontFamily: SERIF, fontSize: 40, color: C.ink, margin: "14px 0 18px" }}>Still needed</div>
        {["Exact address", "Cleaning fee", "Caution deposit", "House rules", "First available date"].map((m, i) => (
          <div key={m} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 0", borderBottom: `2px solid ${C.line}`, opacity: ease(t, 0.2 + i * 0.25, 0.3) }}>
            <div style={{ width: 34, height: 34, borderRadius: 17, border: `3px solid ${GOLD}` }} />
            <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: C.ink }}>{m}</span>
          </div>
        ))}
        <div style={{ marginTop: 26, background: "#fbf7ec", border: `2px solid ${GOLD}`, borderRadius: 16, padding: 20, fontFamily: SANS, fontSize: 26, lineHeight: 1.4, color: C.ink, opacity: ease(t, 1.9, 0.5) }}>Not in your brief? Horatio leaves it blank, and never guesses.</div>
      </Device3D>
    </Stage>
  );
};

const Photos = () => {
  const t = useSec();
  const imgs = ["hero-sample-living.jpg", "hero-sample-bedroom.jpg", "hero-sample-kitchen.jpg", "bath-1.jpg", "dining-1.jpg", "living-1.jpg"];
  return (
    <Stage spot={[50, 50]}>
      <Device3D y={250} rx={4} ry={sway(t, 8, 2)} screenBg="#fff">
        <div style={{ fontFamily: SERIF, fontSize: 40, color: C.ink, margin: "14px 0 18px" }}>Photos</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {imgs.map((src, i) => {
            const turn = [0, 0, 90, 0, -90, 0][i] * (1 - seg(t, 1.4 + i * 0.1, 0.7, E.inOut));
            return (
              <div key={src} style={{ position: "relative", opacity: ease(t, 0.2 + i * 0.15, 0.3), scale: String(0.8 + 0.2 * ease(t, 0.2 + i * 0.15, 0.4)) }}>
                <div style={{ rotate: `${turn}deg`, height: 180, borderRadius: 12, overflow: "hidden" }}><Img src={staticFile(`img/${src}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
                {i === 1 && t > 3.6 && <div style={{ position: "absolute", left: 10, top: 10, opacity: ease(t, 3.6, 0.3) }}><Badge bg={GOLD} fg={C.ink} size={20}>Cover</Badge></div>}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 20, fontFamily: SANS, fontWeight: 700, fontSize: 26, color: t > 2.6 ? C.ok : C.muted }}>{t > 2.6 ? "✓ Optimised and upright" : "Optimising photos…"}</div>
      </Device3D>
    </Stage>
  );
};

const Submit = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 50]}>
      <Device3D y={250} rx={4} ry={sway(t, -6, 2)} screenBg="#fff">
        <div style={{ fontFamily: SERIF, fontSize: 40, color: C.ink, margin: "14px 0 18px" }}>Final review</div>
        <div style={{ border: `3px solid ${C.line}`, borderRadius: 16, padding: 20, opacity: ease(t, 0.1, 0.4) }}>
          {[["You receive", "₦150,000 / night"], ["Guest service fee", "Added on top"], ["Cleaning", "Shown separately"]].map(([k, v]) => <div key={k} style={{ display: "flex", justifyContent: "space-between", fontFamily: SANS, fontSize: 26, padding: "8px 0", color: C.muted }}><span>{k}</span><b style={{ color: C.ink }}>{v}</b></div>)}
        </div>
        <div style={{ display: "flex", gap: 16, alignItems: "center", margin: "26px 0", opacity: ease(t, 1.2, 0.3) }}>
          <Tick p={seg(t, 1.3, 0.3)} size={50} />
          <span style={{ fontFamily: SANS, fontSize: 26, color: C.ink, lineHeight: 1.3 }}>I own this property or hold a signed management mandate</span>
        </div>
        <Btn label="Submit for HAMLET review" doneAt={2.4} done="Submitted" size={28} />
      </Device3D>
    </Stage>
  );
};

const Checked = () => {
  const t = useSec();
  const chain = ["In review", "Checked by HAMLET", "Live for guests"];
  return (
    <Stage spot={[50, 45]}>
      {chain.map((s, i) => (
        <div key={s} style={{ position: "absolute", left: 150, top: 640 + i * 220, display: "flex", alignItems: "center", gap: 34, opacity: ease(t, 0.2 + i * 0.7, 0.4) }}>
          <Tick p={seg(t, 0.3 + i * 0.7, 0.4)} size={100} color={i === 2 ? C.gold : C.ok} />
          <span style={{ fontFamily: SERIF, fontSize: 80, color: i === 2 ? GOLD : C.paper, letterSpacing: "-0.03em" }}>{s}</span>
        </div>
      ))}
    </Stage>
  );
};

export const GlowFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const off4 = L[4].start - L[3].start;
  const sfx: Sfx[] = [
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ at: at(1, 0.1 + i * 0.12), name: "notify", vol: 0.12 })),
    { at: at(2), name: "boom", vol: 0.35 },
    { at: at(4, 4.6 - off4), name: "tap", vol: 0.5 },
    ...(L[5].words ?? []).map((w) => ({ at: L[5].start + w.s + 0.1, name: "spark", vol: 0.25 })),
    { at: at(7, 1.4), name: "swoosh", vol: 0.25 }, { at: at(7, 3.6), name: "tap", vol: 0.4 },
    { at: at(8, 1.3), name: "tap", vol: 0.4 }, { at: at(8, 2.4), name: "tap", vol: 0.5 },
    ...[0, 1, 2].map((i) => ({ at: at(9, 0.3 + i * 0.7), name: "pop", vol: 0.3 })), { at: at(9, 1.7), name: "glass", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>
        {[<S0 />, <S1 />, <S2 />, <BriefPhone offset={0} />, <BriefPhone offset={off4} />, <Fields />, <Missing />, <Photos />, <Submit />, <Checked />,
          <FilmEnd a="From chaos" b="to listed." cta={<GoldButton>List with Horatio</GoldButton>} fine="hamlet.rest/partners/apply · Every listing is checked before it goes live." />]}
      </Beats>
      <Captions vid={VID} until={L[10].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
