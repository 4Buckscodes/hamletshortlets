import React from "react";
import { AbsoluteFill, Img, Sequence, staticFile } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { VoWord } from "../vo/timings";
import { Badge, Tick } from "../explain/ui";
import { C, Device3D, FilmEnd, GOLD, GoldButton, NIGHT, Plate, Reveal, SANS, SERIF, Stage, Stamp, ease, sway } from "../film/kit";
import { E, clamp, seg } from "../anim";

/**
 * "The ring light": a UGC-style storytime that starts as an online-shopping fail
 * (expectation vs reality) and turns, mid-video, into a bad shortlet booking, then lands on HAMLET.
 * Tolu is an illustrated character filming herself on her phone. A dramatisation.
 */
const VID = "viralRingLight";

/* ---------- timing helpers ---------- */
const wordAt = (i: number, word: string, nth = 0) => {
  const ws = lines(VID)[i].words ?? [];
  const hits = ws.filter((x) => x.w.toLowerCase().replace(/[^a-z']/g, "").startsWith(word));
  return (hits[nth] ?? hits[0])?.s ?? 0;
};
/** scene time of a word in line i (scene clock starts 0.12 s before the line) */
const sw = (i: number, word: string, nth = 0) => wordAt(i, word, nth) + 0.12;
/** mouth openness 0..1 from the word timings of line i, at scene time t */
const talk = (t: number, i: number) => {
  const lt = t - 0.12;
  const ws: VoWord[] = lines(VID)[i].words ?? [];
  const w = ws.find((x) => lt >= x.s - 0.02 && lt <= x.e + 0.02);
  if (!w) return 0;
  return 0.25 + 0.75 * Math.abs(Math.sin((lt - w.s) * Math.PI * 6.5));
};
const blinkAt = (t: number) => {
  const p = (t + 0.7) % 3.3;
  return p < 0.13 ? 1 - Math.abs(p - 0.065) / 0.065 : 0;
};

/* ---------- Tolu ---------- */
const SK = "#9A6441", SK2 = "#7E5034", HAIR = "#17100D", LIP = "#6E3428", TEE = "#D9902E", WRAP = "#1F6B53";
type Expr = "smile" | "grin" | "flat" | "sad";

const Mouth: React.FC<{ open: number; expr: Expr }> = ({ open, expr }) => {
  const y = 1000;
  const w = expr === "grin" ? 168 : 130;
  const h = open * 62 + (expr === "grin" ? 34 : 0);
  if (h < 4) {
    const curve = expr === "sad" ? -22 : expr === "flat" ? 2 : 26;
    return <path d={`M${540 - w / 2} ${y} Q540 ${y + curve} ${540 + w / 2} ${y}`} fill="none" stroke={LIP} strokeWidth={12} strokeLinecap="round" />;
  }
  const top = expr === "sad" ? 10 : expr === "flat" ? 2 : -6;
  return (
    <g>
      <path d={`M${540 - w / 2} ${y} Q540 ${y + top} ${540 + w / 2} ${y} Q540 ${y + h * 1.9} ${540 - w / 2} ${y}Z`} fill="#2A0F0B" stroke={LIP} strokeWidth={9} strokeLinejoin="round" />
      <path d={`M${540 - w / 2 + 18} ${y + 4} Q540 ${y + top + 16} ${540 + w / 2 - 18} ${y + 4} L${540 + w / 2 - 26} ${y + 6} Q540 ${y + 22} ${540 - w / 2 + 26} ${y + 6}Z`} fill="#F6F1E6" />
      {h > 26 && <ellipse cx={540} cy={y + h * 0.78} rx={w * 0.24} ry={h * 0.22} fill="#C4574E" />}
    </g>
  );
};

const Eye: React.FC<{ cx: number; blink: number; expr: Expr }> = ({ cx, blink, expr }) => {
  const squint = expr === "grin" ? 0.45 : 0;
  const ry = 31 * Math.max(0.06, 1 - Math.max(blink, squint));
  return (
    <g>
      <ellipse cx={cx} cy={830} rx={47} ry={ry} fill="#FBF7EF" />
      {ry > 6 && <circle cx={cx + 4} cy={832} r={Math.min(25, ry)} fill="#2A1A12" />}
      {ry > 6 && <circle cx={cx + 12} cy={823} r={7} fill="#fff" />}
      <path d={`M${cx - 52} ${830 - ry * 0.6} Q${cx} ${830 - ry - 12} ${cx + 52} ${830 - ry * 0.6}`} fill="none" stroke={HAIR} strokeWidth={9} strokeLinecap="round" />
      <path d={`M${cx + (cx < 540 ? -50 : 50)} ${830 - ry * 0.6} l${cx < 540 ? -16 : 16} -10`} stroke={HAIR} strokeWidth={6} strokeLinecap="round" />
    </g>
  );
};

const Brows: React.FC<{ expr: Expr }> = ({ expr }) => {
  const lift = expr === "grin" ? -14 : 0;
  const inner = expr === "sad" ? -18 : expr === "flat" ? 8 : 0;
  return (
    <g fill="none" stroke={HAIR} strokeWidth={15} strokeLinecap="round">
      <path d={`M390 ${752 + lift} Q440 ${728 + lift} ${492} ${752 + lift + inner}`} />
      <path d={`M588 ${752 + lift + inner} Q640 ${728 + lift} 690 ${752 + lift}`} />
    </g>
  );
};

/** hand: palm with curled fingers ("hold"), thumb up ("thumb") or open wave ("open"). Drawn at (x, y). */
const Hand: React.FC<{ x: number; y: number; kind?: "hold" | "thumb" | "open"; rot?: number }> = ({ x, y, kind = "hold", rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    {kind === "open" ? (
      <g fill={SK}>
        <ellipse cx={0} cy={20} rx={62} ry={70} />
        {[-42, -14, 14, 42].map((dx, i) => <rect key={i} x={dx - 13} y={-78 + Math.abs(dx) * 0.35} width={26} height={90} rx={13} />)}
        <ellipse cx={-70} cy={30} rx={18} ry={40} transform="rotate(-35 -70 30)" />
      </g>
    ) : (
      <g fill={SK}>
        <rect x={-62} y={-30} width={124} height={120} rx={44} />
        {kind === "thumb" && <rect x={-20} y={-108} width={40} height={96} rx={20} />}
        {[0, 1, 2, 3].map((k) => <rect key={k} x={-64 + (kind === "thumb" ? 6 : 0)} y={-30 + k * 28} width={kind === "thumb" ? 112 : 128} height={30} rx={15} fill={SK2} opacity={0.35} />)}
        {kind === "hold" && <ellipse cx={-58} cy={-6} rx={20} ry={36} transform="rotate(25 -58 -6)" />}
      </g>
    )}
  </g>
);

const Box: React.FC<{ open: number }> = ({ open }) => (
  <g>
    <rect x={-150} y={-200} width={300} height={210} rx={10} fill="#C8975A" />
    <rect x={-150} y={-200} width={300} height={36} fill="#B9874A" />
    <rect x={-24} y={-200} width={48} height={210} fill="#E3C28E" opacity={0.85} />
    <rect x={-120} y={-120} width={110} height={70} rx={6} fill="#F4EEE2" />
    {[0, 1, 2].map((k) => <rect key={k} x={-110} y={-108 + k * 18} width={80 - k * 18} height={7} rx={3} fill="#9A9187" />)}
    <g transform={`translate(-150 -200) rotate(${-open * 120})`}><rect x={0} y={-6} width={150} height={12} rx={4} fill="#B07E43" /></g>
    <g transform={`translate(150 -200) rotate(${open * 120})`}><rect x={-150} y={-6} width={150} height={12} rx={4} fill="#B07E43" /></g>
  </g>
);

const TinyRing: React.FC<{ x: number; y: number; s?: number; glow?: number }> = ({ x, y, s = 1, glow = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle r={34} fill="rgba(255,248,220,0.5)" opacity={glow} style={{ filter: "blur(8px)" }} />
    <circle r={20} fill="none" stroke="#FFFDF5" strokeWidth={7} />
    <rect x={-2.5} y={20} width={5} height={26} fill="#2b2b2b" />
    <path d="M-12 50 L0 44 L12 50" stroke="#2b2b2b" strokeWidth={4} fill="none" />
  </g>
);

const Tolu: React.FC<{ mouth: number; expr: Expr; blink: number; children?: React.ReactNode; arm?: { x: number; y: number } | null }> = ({ mouth, expr, blink, children, arm }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    {/* hair: afro puff and sides */}
    <g fill={HAIR}>
      <circle cx={540} cy={560} r={330} />
      <circle cx={300} cy={720} r={175} /><circle cx={780} cy={720} r={175} />
      {[...Array(14)].map((_, k) => { const a = Math.PI * (1.05 + (k / 13) * 0.9); return <circle key={k} cx={540 + Math.cos(a) * 330} cy={560 + Math.sin(a) * 330} r={46} />; })}
    </g>
    {/* tee and neck */}
    <path d="M150 1920 L190 1420 Q220 1290 400 1240 Q540 1270 680 1240 Q860 1290 890 1420 L930 1920Z" fill={TEE} />
    <rect x={468} y={1050} width={144} height={220} rx={50} fill={SK2} />
    <path d="M430 1246 Q540 1330 650 1246" fill="none" stroke="#B97520" strokeWidth={16} />
    {/* ears + hoops */}
    <ellipse cx={292} cy={850} rx={34} ry={54} fill={SK2} /><ellipse cx={788} cy={850} rx={34} ry={54} fill={SK2} />
    <circle cx={290} cy={935} r={38} fill="none" stroke={GOLD} strokeWidth={9} /><circle cx={790} cy={935} r={38} fill="none" stroke={GOLD} strokeWidth={9} />
    {/* face */}
    <ellipse cx={540} cy={830} rx={250} ry={282} fill={SK} />
    <path d="M300 700 Q540 560 780 700 L780 640 Q540 500 300 640Z" fill={WRAP} />
    <path d="M318 668 Q540 548 762 668" fill="none" stroke="#F1C76A" strokeWidth={6} strokeDasharray="4 16" strokeLinecap="round" />
    <Brows expr={expr} />
    <Eye cx={445} blink={blink} expr={expr} /><Eye cx={635} blink={blink} expr={expr} />
    <path d="M528 880 Q518 930 540 940 Q562 930 552 880" fill="none" stroke={SK2} strokeWidth={8} strokeLinecap="round" />
    <ellipse cx={398} cy={935} rx={44} ry={22} fill="#C4574E" opacity={0.22} /><ellipse cx={682} cy={935} rx={44} ry={22} fill="#C4574E" opacity={0.22} />
    <Mouth open={mouth} expr={expr} />
    {/* arm to the held hand */}
    {arm && <path d={`M900 1900 Q930 1520 ${arm.x + 30} ${arm.y + 70}`} fill="none" stroke={SK} strokeWidth={96} strokeLinecap="round" />}
    {arm && <path d="M845 1470 Q900 1440 935 1560 L960 1700 L860 1700Z" fill={TEE} />}
    {children}
  </svg>
);

/* ---------- the room and the UGC frame ---------- */
const Bedroom: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ filter: "blur(7px)", transform: "scale(1.05)" }}>
    <AbsoluteFill style={{ background: "linear-gradient(180deg,#E6D1B6 0%,#D8BE9C 100%)" }} />
    <div style={{ position: "absolute", left: 40, top: 300, width: 330, height: 520, borderRadius: 10, overflow: "hidden", border: "16px solid #F4ECDE" }}>
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#F2A35A 0%,#C9667A 55%,#5A4A7A 100%)" }} />
      <svg width={330} height={520} style={{ position: "absolute", inset: 0 }}>{[30, 90, 150, 210, 270].map((x, k) => <rect key={k} x={x - 10} y={300 - (k % 2 ? 80 : 150) - k * 6} width={48} height={260} fill="#3A2C48" />)}</svg>
    </div>
    <div style={{ position: "absolute", left: 760, top: 560, width: 320, height: 18, background: "#8B5E3C" }} />
    <div style={{ position: "absolute", left: 800, top: 470, width: 70, height: 90, background: "#2F6E5A", borderRadius: "40% 40% 10% 10%" }} />
    {[0, 1, 2].map((k) => <div key={k} style={{ position: "absolute", left: 900 + k * 34, top: 470 + k * 8, width: 26, height: 90 - k * 8, background: ["#244C7A", "#B8923A", "#8A3A2E"][k] }} />)}
    <svg width={1080} height={300} style={{ position: "absolute", left: 0, top: 120 }}>
      <path d="M0 40 Q540 160 1080 40" fill="none" stroke="#5E4A36" strokeWidth={3} />
      {[...Array(13)].map((_, k) => { const x = 40 + k * 82; const y = 40 + 120 * (1 - Math.pow((x - 540) / 540, 2)) * 0.98; const on = 0.6 + 0.4 * Math.sin(t * 3 + k); return <circle key={k} cx={x} cy={y + 8} r={10} fill="#FFD98A" opacity={on} />; })}
    </svg>
  </AbsoluteFill>
);

const TextBox: React.FC<{ children: React.ReactNode; at?: number; top?: number }> = ({ children, at = 0, top = 240 }) => {
  const t = useSec();
  const p = seg(t, at, 0.25, E.back);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", opacity: clamp(p * 3), scale: String(0.9 + 0.1 * p) }}>
      <div style={{ background: "#fff", color: "#111", borderRadius: 14, padding: "14px 26px", fontFamily: SANS, fontWeight: 800, fontSize: 50, letterSpacing: "-0.01em", boxShadow: "0 6px 20px rgba(0,0,0,0.18)", maxWidth: 900, textAlign: "center" }}>{children}</div>
    </div>
  );
};

const Handle: React.FC = () => (
  <div style={{ position: "absolute", left: 60, top: 1458, display: "flex", alignItems: "center", gap: 14, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: "#fff", textShadow: "0 2px 8px rgba(0,0,0,0.5)" }}>
    <div style={{ width: 54, height: 54, borderRadius: 27, background: WRAP, border: "3px solid #fff" }} />@tolu.in.lagos
  </div>
);

const Dramatised: React.FC = () => (
  <div style={{ position: "absolute", right: 50, top: 1820, fontFamily: SANS, fontSize: 24, color: "rgba(255,255,255,0.75)", textShadow: "0 1px 4px rgba(0,0,0,0.6)" }}>A dramatisation</div>
);

/** Handheld phone camera: small drift, optional punch-in around a point, optional colour drain. */
const Selfie: React.FC<{ t: number; zoom?: number; ox?: number; oy?: number; drain?: number; bg?: React.ReactNode; over?: React.ReactNode; children: React.ReactNode }> = ({ t, zoom = 1, ox = 540, oy = 900, drain = 0, bg, over, children }) => {
  const dx = Math.sin(t * 1.7) * 7 + Math.sin(t * 3.9) * 3;
  const dy = Math.cos(t * 1.3) * 8 + Math.sin(t * 4.4) * 2;
  const rot = Math.sin(t * 1.1) * 0.6;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transformOrigin: `${ox}px ${oy}px`, transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${1.04 * zoom})`, filter: `grayscale(${drain}) brightness(${1 - 0.38 * drain})` }}>
        {bg ?? <Bedroom t={t} />}
        {children}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 75% at 50% 45%, transparent 60%, rgba(0,0,0,0.35) 100%)" }} />
      <AbsoluteFill style={{ filter: `grayscale(${drain})` }}>{over}<Handle /><Dramatised /></AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- scenes ---------- */
/* 0. "So I ordered a ring light online." */
const S0 = () => {
  const t = useSec();
  const by = 1340 - 30 * ease(t, 0.3, 0.6);
  return (
    <Selfie t={t} over={<TextBox at={0.15}>ordered a ring light online</TextBox>}>
      <Tolu mouth={talk(t, 0)} expr="smile" blink={blinkAt(t)} arm={{ x: 760, y: by }}>
        <g transform={`translate(760 ${by}) rotate(${sway(t, -4, 3, 2)})`}><Box open={0} /></g>
        <Hand x={760} y={by + 10} />
      </Tolu>
    </Selfie>
  );
};

/* 1. "Look at what they sent me." — the box opens, a tiny ring light pops up, the camera punches in */
const S1 = () => {
  const t = useSec();
  const L = lines(VID)[1];
  const openAt = sw(1, "sent") - 0.1;
  const rev = L.dur + 0.2;
  const by = 1300 - 60 * ease(t, 0, 0.5);
  const pop = seg(t, rev, 0.45, E.back);
  const zoom = 1 + 0.42 * seg(t, rev + 0.1, 0.35, E.out);
  return (
    <Selfie t={t} zoom={zoom} ox={740} oy={1040} over={<TextBox at={0.05}>the ring light:</TextBox>}>
      <Tolu mouth={talk(t, 1)} expr={t > rev ? "flat" : "smile"} blink={t > rev + 0.2 && t < rev + 0.4 ? 1 : blinkAt(t)} arm={{ x: 740, y: by }}>
        <g transform={`translate(740 ${by})`}><Box open={ease(t, openAt, 0.35)} /></g>
        {t > rev && <TinyRing x={740} y={by - 200 - 70 * pop} s={pop} />}
        <Hand x={740} y={by + 10} />
      </Tolu>
    </Selfie>
  );
};

/* 2. "It's the size of my thumb." — thumb next to it, expectation vs reality, she laughs */
const S2 = () => {
  const t = useSec();
  const zoom = 1.42 - 0.3 * seg(t, 1.1, 1.0, E.inOut);
  return (
    <Selfie t={t} zoom={zoom} ox={740} oy={1040} over={<>
      <div style={{ position: "absolute", left: 50, top: 1040, width: 300, height: 380, background: "#fff", padding: 14, boxShadow: "0 10px 30px rgba(0,0,0,0.3)", rotate: "-6deg", opacity: ease(t, 0.25, 0.3) }}>
        <div style={{ height: 290, background: "linear-gradient(180deg,#d9d6d0,#bdb8b0)", position: "relative" }}>
          <div style={{ position: "absolute", left: 70, top: 30, width: 150, height: 150, borderRadius: "50%", border: "18px solid #fffdf5", boxShadow: "0 0 40px rgba(255,250,220,0.9)", boxSizing: "border-box" }} />
          <div style={{ position: "absolute", left: 142, top: 175, width: 6, height: 110, background: "#333" }} />
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 30, color: "#111", textAlign: "center", marginTop: 14 }}>expectation</div>
      </div>
      <TextBox at={0.05}>expectation vs reality</TextBox>
    </>}>
      <Tolu mouth={talk(t, 2)} expr={t > 1.2 ? "grin" : "flat"} blink={blinkAt(t)} arm={{ x: 720, y: 1180 }}>
        <Hand x={720} y={1180} kind="thumb" />
        <TinyRing x={790} y={1030} s={0.9} />
        <g opacity={ease(t, sw(2, "thumb") - 0.1, 0.3)}>
          <path d="M770 955 L785 995" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
          <text x={760} y={940} textAnchor="middle" fill="#fff" fontFamily={SANS} fontWeight={800} fontSize={44} style={{ paintOrder: "stroke" }} stroke="#111" strokeWidth={8}>reality</text>
        </g>
      </Tolu>
    </Selfie>
  );
};

/* 3. "Funny, right? It wasn't funny in December." — the laugh drains out */
const S3 = () => {
  const t = useSec();
  const turn = sw(3, "wasn") - 0.15;
  const d = seg(t, turn, 0.6, E.inOut);
  const zoom = 1.05 + 0.18 * seg(t, turn, 2.6, E.inOut);
  return (
    <Selfie t={t} zoom={zoom} ox={540} oy={860} drain={d} over={t < turn ? <TextBox at={0}>funny, right?</TextBox> : <TextBox at={turn}>it wasn’t funny in december</TextBox>}>
      <Tolu mouth={talk(t, 3)} expr={t < turn ? "grin" : "sad"} blink={blinkAt(t)} arm={t < turn ? { x: 720, y: 1200 } : null}>
        {t < turn && <><Hand x={720} y={1200} kind="thumb" /><TinyRing x={790} y={1050} s={0.9} /></>}
      </Tolu>
    </Selfie>
  );
};

/* 4. "Same story, different order. The apartment I booked for my family." — the listing */
const FeedPost = () => (
  <div>
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <div style={{ width: 52, height: 52, borderRadius: 26, background: "#d9d2c3" }} />
      <div><div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 24, color: C.ink }}>lekki_palace_stays</div><div style={{ fontFamily: SANS, fontSize: 20, color: C.muted }}>Sponsored</div></div>
    </div>
    <div style={{ height: 470, borderRadius: 14, overflow: "hidden" }}><Img src={staticFile("img/penthouse.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
    <div style={{ marginTop: 16, fontFamily: SANS, fontSize: 24, lineHeight: 1.4, color: C.ink }}><b>lekki_palace_stays</b> Luxury 3-bed for families. 24/7 light. December dates open. DM to book.</div>
  </div>
);
const S4 = () => {
  const t = useSec();
  const show = sw(4, "apartment") - 0.25;
  return (
    <Stage light="rgba(255,255,255,0.06)">
      <Stamp at={0} top={200} color="#9aa3b2">DECEMBER · LEKKI</Stamp>
      <Reveal text="Same story." at={0.05} top={560} size={104} />
      <Reveal text="Different *order.*" at={sw(4, "different") - 0.1} top={690} size={104} />
      {t > show && (
        <div style={{ position: "absolute", inset: 0, opacity: ease(t, show, 0.35) }}>
          <AbsoluteFill style={{ background: NIGHT }} />
          <Stamp at={-1} top={200} color="#9aa3b2">DECEMBER · LEKKI</Stamp>
          <Device3D y={300} rx={sway(t, 8, 2)} ry={sway(t, -14, 3, 0.4)} scale={0.9 + 0.08 * ease(t, show, 2.5)}><FeedPost /></Device3D>
        </div>
      )}
    </Stage>
  );
};

/* 5. "The photos? A palace. The arrival? No light, no water, and a host who stopped picking up." */
const Label: React.FC<{ children: React.ReactNode; color?: string; at?: number }> = ({ children, color = GOLD, at = 0 }) => {
  const t = useSec();
  return <div style={{ position: "absolute", left: 0, right: 0, top: 220, display: "flex", justifyContent: "center", opacity: ease(t, at, 0.3) }}><div style={{ border: `3px solid ${color}`, color, background: "rgba(0,0,0,0.6)", borderRadius: 999, padding: "10px 30px", fontFamily: "monospace", fontSize: 34, letterSpacing: "0.2em" }}>{children}</div></div>;
};
const S5 = () => {
  const t = useSec();
  const arr = sw(5, "arrival") - 0.35;
  const host = sw(5, "host") - 0.3;
  if (t < arr) {
    return (
      <AbsoluteFill style={{ background: "#000" }}>
        <Plate src="penthouse.jpg" dim={0.15} from={1.2} to={1.05} dur={3} />
        <AbsoluteFill style={{ background: "radial-gradient(ellipse 70% 50% at 50% 40%, rgba(255,230,170,0.18), transparent 70%)" }} />
        <Label>THE PHOTOS</Label>
        <Dramatised />
      </AbsoluteFill>
    );
  }
  const u = t - arr;
  const tx = 540 + Math.sin(u * 1.3) * 220, ty = 820 + Math.cos(u * 0.9) * 160;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ filter: "grayscale(0.7) brightness(0.55)" }}><Plate src="penthouse.jpg" dim={0} from={1.1} to={1.16} dur={4} /></AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle 260px at ${tx}px ${ty}px, rgba(0,0,0,0.1), rgba(0,0,0,0.94) 100%)` }} />
      <Label color="#d9604f">THE ARRIVAL</Label>
      {t > host && (
        <div style={{ position: "absolute", left: 120, right: 120, top: 1080, background: "rgba(10,12,18,0.94)", borderRadius: 30, padding: "34px 40px", textAlign: "center", opacity: ease(t, host, 0.35), translate: `0 ${(1 - ease(t, host, 0.4)) * 30}px` }}>
          <div style={{ fontFamily: SANS, fontSize: 28, color: "#9aa3b2" }}>Calling host… (4th try)</div>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, color: C.paper, marginTop: 14 }}>No answer</div>
        </div>
      )}
      <Dramatised />
    </AbsoluteFill>
  );
};

/* 6. Kani: "You can laugh off a ring light. You can't laugh off a trip home." */
const S6 = () => {
  const t = useSec();
  const b = sw(6, "can't") - 0.15;
  return (
    <Stage spot={[50, 44]}>
      <div style={{ opacity: 1 - 0.55 * ease(t, b, 0.5) }}><Reveal text="You can laugh off a ring light." at={0.1} top={600} size={92} stagger={0.06} /></div>
      <Reveal text="You can’t laugh off a *trip *home." at={b} top={900} size={104} stagger={0.08} />
    </Stage>
  );
};

/* 7. "On HAMLET, look for the Verified badge. It means we've been there." */
const S7 = () => {
  const t = useSec();
  const checks = ["Visited on site", "Photos are real", "Who can let it"];
  const v = sw(7, "verified") - 0.2;
  return (
    <Stage>
      <div style={{ position: "absolute", left: 0, right: 0, top: 190, textAlign: "center", fontFamily: SERIF, fontSize: 96, color: C.paper, letterSpacing: "-0.03em", opacity: ease(t, 0.05, 0.5) }}>On <span style={{ color: GOLD }}>HAMLET.</span></div>
      <Device3D y={370} w={600} x={240} rx={6} ry={sway(t, -12, 3, 0.4)} screenBg="#fff">
        <div style={{ height: 360, borderRadius: 14, overflow: "hidden", position: "relative" }}>
          <Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", left: 14, top: 14, opacity: ease(t, v, 0.4) }}><Badge size={22}>✓ Verified by HAMLET</Badge></div>
        </div>
        <div style={{ fontFamily: SERIF, fontSize: 34, color: C.ink, margin: "18px 0 8px" }}>Sample stay</div>
        {checks.map((c, i) => (
          <div key={c} style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 0", borderBottom: `2px solid ${C.line}` }}>
            <Tick p={seg(t, v + 0.2 + i * 0.45, 0.35)} size={44} />
            <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 28, color: C.ink, opacity: 0.35 + 0.65 * seg(t, v + 0.2 + i * 0.45, 0.3) }}>{c}</span>
          </div>
        ))}
      </Device3D>
    </Stage>
  );
};

/* 8. "You request first, and pay only when the host says yes." */
const S8 = () => {
  const t = useSec();
  const yes = sw(8, "yes") - 0.15;
  return (
    <Stage>
      <Device3D y={330} w={600} x={240} rx={4} ry={sway(t, 12, 2)} screenBg="#fff">
        <div style={{ paddingTop: 30 }}>
          <div style={{ fontFamily: SERIF, fontSize: 44, color: C.ink }}>Request sent</div>
          <div style={{ fontFamily: SANS, fontSize: 26, color: C.muted, marginTop: 8 }}>Dec 20 – 27 · 4 guests</div>
          <div style={{ marginTop: 50, textAlign: "center", fontFamily: SANS, fontSize: 28, color: C.muted }}>Charged now</div>
          <div style={{ textAlign: "center", fontFamily: SERIF, fontSize: 180, color: C.ok, scale: String(0.85 + 0.15 * ease(t, 0.5, 0.5)) }}>₦0</div>
          <div style={{ marginTop: 20, opacity: ease(t, yes, 0.35), scale: String(0.9 + 0.1 * seg(t, yes, 0.4, E.back)) }}>
            <div style={{ background: C.ok, color: "#fff", borderRadius: 16, padding: "18px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 30, textAlign: "center" }}>✓ The host said yes · now you pay</div>
          </div>
        </div>
      </Device3D>
    </Stage>
  );
};

/* 9. "Same as the photos." — Tolu again, happy, in a stay that matches; then the end card */
const S9 = () => {
  const t = useSec();
  const end = sw(9, "book") - 0.25;
  if (t >= end) {
    return (
      <AbsoluteFill style={{ opacity: ease(t, end, 0.3) }}>
        <FilmEndShifted from={end}>
          <FilmEnd a="Book Lagos" b="without the gamble." cta={<GoldButton>Find your stay · hamlet.rest</GoldButton>} fine="A dramatisation. Tolu, the listing and the calls are illustrative." />
        </FilmEndShifted>
      </AbsoluteFill>
    );
  }
  const bg = (
    <AbsoluteFill style={{ filter: "blur(6px)", transform: "scale(1.06)" }}>
      <Img src={staticFile("img/hero-sample-lounge.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      <AbsoluteFill style={{ background: "rgba(255,240,215,0.12)" }} />
    </AbsoluteFill>
  );
  return (
    <Selfie t={t} bg={bg} over={<TextBox at={0.05}>same as the photos.</TextBox>}>
      <Tolu mouth={0} expr="grin" blink={blinkAt(t)} arm={{ x: 780, y: 1150 + Math.sin(t * 9) * 10 }}>
        <Hand x={780} y={1150 + Math.sin(t * 9) * 10} kind="open" rot={Math.sin(t * 9) * 12} />
      </Tolu>
    </Selfie>
  );
};

/** FilmEnd reads useSec(); shift its clock so it starts at `from` inside this beat. */
const FilmEndShifted: React.FC<{ from: number; children: React.ReactNode }> = ({ from, children }) => {
  return <Sequence from={Math.round(from * 30)} layout="none">{children}</Sequence>;
};

export const RingLight: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [
    { at: at(1, sw(1, "sent") - 0.1), name: "page", vol: 0.35 },
    { at: at(1, L[1].dur + 0.2), name: "pop", vol: 0.55 },
    { at: at(2, sw(2, "thumb")), name: "spark", vol: 0.25 },
    { at: at(3, sw(3, "wasn") - 0.15), name: "rewind", vol: 0.35 },
    { at: at(4, sw(4, "apartment") - 0.25), name: "notify", vol: 0.35 },
    { at: at(5, sw(5, "arrival") - 0.35), name: "door", vol: 0.45 },
    { at: at(5, sw(5, "host") - 0.3), name: "buzz", vol: 0.3 },
    ...[0, 1, 2].map((i) => ({ at: at(7, sw(7, "verified") + i * 0.45), name: "tap", vol: 0.3 })),
    { at: at(8, sw(8, "yes") - 0.15), name: "chime", vol: 0.35 },
    { at: at(9, sw(9, "book") - 0.25), name: "whoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>{[<S0 />, <S1 />, <S2 />, <S3 />, <S4 />, <S5 />, <S6 />, <S7 />, <S8 />, <S9 />]}</Beats>
      <Captions vid={VID} until={at(9, sw(9, "book") - 0.25)} skip={[6]} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
