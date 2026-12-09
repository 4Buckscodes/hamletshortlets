import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, clamp, seg } from "../anim";
import { useSec } from "../kit/kit";

export const GOLD = "#e2be6e";
export const NIGHT = "#04070d";
export const ease = (t: number, a: number, d: number) => seg(t, a, d, E.out);

/** Dark stage: soft spotlight, vignette and moving film grain. */
export const Stage: React.FC<{ children?: React.ReactNode; light?: string; spot?: [number, number]; bg?: string }> = ({ children, light = "rgba(226,190,110,0.16)", spot = [50, 38], bg = NIGHT }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 75% 55% at ${spot[0]}% ${spot[1]}%, ${light}, transparent 70%)` }} />
      {children}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 80% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)", pointerEvents: "none" }} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.07, mixBlendMode: "overlay", pointerEvents: "none" }}>
        <filter id={`g${frame % 4}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 24} /></filter>
        <rect width="1080" height="1920" filter={`url(#g${frame % 4})`} />
      </svg>
    </AbsoluteFill>
  );
};

/** Headline: each word resolves from blur. Wrap gold words in *asterisks*. */
export const Reveal: React.FC<{ text: string; at?: number; size?: number; top?: number; align?: "left" | "center"; color?: string; stagger?: number; serif?: boolean; weight?: number; left?: number; right?: number }> = ({ text, at = 0, size = 110, top = 300, align = "center", color = C.paper, stagger = 0.07, serif = true, weight = 440, left = 70, right = 70 }) => {
  const t = useSec();
  const words = text.split(" ");
  return (
    <div style={{ position: "absolute", left, right, top, textAlign: align, fontFamily: serif ? SERIF : SANS, fontWeight: weight, fontSize: size, lineHeight: 1.02, letterSpacing: serif ? "-0.035em" : "-0.01em", color }}>
      {words.map((w, i) => {
        const gold = w.startsWith("*");
        const clean = w.replace(/\*/g, "");
        const p = at < 0 ? 1 : ease(t, at + i * stagger, 0.7);
        return (
          <span key={i} style={{ display: "inline-block", marginRight: "0.22em", opacity: p, filter: `blur(${(1 - p) * 14}px)`, translate: `0 ${(1 - p) * 24}px`, color: gold ? GOLD : undefined }}>{clean}</span>
        );
      })}
    </div>
  );
};

/** Small mono caption, like a scene timestamp. */
export const Stamp: React.FC<{ children: React.ReactNode; at?: number; top?: number; color?: string }> = ({ children, at = 0, top = 180, color = GOLD }) => {
  const t = useSec();
  const p = ease(t, at, 0.5);
  return <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", fontFamily: "monospace", fontSize: 32, letterSpacing: "0.18em", color, opacity: p, translate: `0 ${(1 - p) * 12}px` }}>{children}</div>;
};

/** A phone in true 3D: metal frame with thickness, glass highlight and floor shadow. */
export const Device3D: React.FC<{ children: React.ReactNode; x?: number; y?: number; w?: number; rx?: number; ry?: number; rz?: number; scale?: number; screenBg?: string; glow?: number }> = ({ children, x = 215, y = 430, w = 650, rx = 0, ry = 0, rz = 0, scale = 1, screenBg = C.paper, glow = 0 }) => {
  const h = w * 2.05;
  const depth = 22;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, perspective: 2400 }}>
      <div style={{ position: "absolute", left: w * 0.08, right: w * 0.08, top: h + 50, height: 70, borderRadius: "50%", background: "rgba(0,0,0,0.55)", filter: "blur(28px)", scale: String(scale * (1 - Math.abs(rx) / 120)) }} />
      <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})` }}>
        {[...Array(6)].map((_, i) => (
          <div key={i} style={{ position: "absolute", inset: 0, borderRadius: w * 0.15, background: i === 5 ? "#2a2f38" : "#1a1e25", transform: `translateZ(${-depth + i * (depth / 6)}px)`, boxShadow: i === 0 ? "0 60px 120px rgba(0,0,0,0.6)" : "none" }} />
        ))}
        <div style={{ position: "absolute", inset: 0, borderRadius: w * 0.15, background: "linear-gradient(145deg,#4a505c,#15181e 40%,#30353f 70%,#0d0f13)", transform: "translateZ(1px)", padding: w * 0.03, boxShadow: glow ? `0 0 ${80 * glow}px rgba(226,190,110,${0.45 * glow})` : "none" }}>
          <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: w * 0.125, background: "#000", padding: w * 0.012 }}>
            <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: w * 0.115, overflow: "hidden", background: screenBg }}>
              <div style={{ height: 60, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 40px", fontFamily: SANS, fontWeight: 700, fontSize: 22, color: screenBg === C.paper || screenBg === "#fff" ? C.ink : C.paper }}>
                <span>9:41</span><span>●●● ▮</span>
              </div>
              <div style={{ position: "absolute", left: "50%", top: 14, width: 130, height: 34, borderRadius: 17, background: "#000", translate: "-50% 0" }} />
              <div style={{ position: "relative", padding: "4px 26px 26px", height: "calc(100% - 60px)" }}>{children}</div>
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(120deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.02) 32%, transparent 60%)", pointerEvents: "none" }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Gleam that passes over its children once. */
export const Sweep: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const t = useSec();
  const p = clamp((t - at) / 1.1);
  return (
    <div style={{ position: "relative", overflow: "hidden", ...style }}>
      {children}
      {p > 0 && p < 1 && <div style={{ position: "absolute", top: 0, bottom: 0, left: `${-40 + p * 160}%`, width: "30%", background: "linear-gradient(100deg, transparent, rgba(255,240,210,0.22), transparent)", mixBlendMode: "screen", filter: "blur(6px)", pointerEvents: "none" }} />}
    </div>
  );
};

/** Number that counts up with an eased roll. */
export const Counter: React.FC<{ to: number; at: number; dur?: number; prefix?: string; size?: number; color?: string }> = ({ to, at, dur = 1.6, prefix = "₦", size = 200, color = C.paper }) => {
  const t = useSec();
  const v = Math.round(to * seg(t, at, dur, E.out) / 1000) * 1000;
  return <span style={{ fontFamily: SERIF, fontSize: size, letterSpacing: "-0.04em", color, fontVariantNumeric: "tabular-nums" }}>{prefix}{v.toLocaleString("en-NG")}</span>;
};

/** Full-bleed photo with a slow push and optional darkening. */
export const Plate: React.FC<{ src: string; dim?: number; from?: number; to?: number; dur?: number; pos?: string; opacity?: number }> = ({ src, dim = 0.5, from = 1.12, to = 1.0, dur = 6, pos = "50% 50%", opacity = 1 }) => {
  const t = useSec();
  return (
    <AbsoluteFill style={{ opacity }}>
      <Img src={staticFile(`img/${src}`)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos, scale: String(from + (to - from) * seg(t, 0, dur, E.soft)) }} />
      <AbsoluteFill style={{ background: NIGHT, opacity: dim }} />
    </AbsoluteFill>
  );
};

/** Slow drift helper for a floating device: gentle sway around a base angle. */
export const sway = (t: number, base: number, amp = 4, speed = 0.5) => base + Math.sin(t * speed) * amp;

/** Premium end card used by all three films. */
export const FilmEnd: React.FC<{ a: string; b: string; cta: React.ReactNode; fine?: string }> = ({ a, b, cta, fine }) => {
  const t = useSec();
  return (
    <Stage spot={[50, 45]}>
      <Reveal text={a} at={0.1} top={560} size={112} />
      <Reveal text={`*${b.split(" ").join(" *")}`} at={0.5} top={690} size={112} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1000, display: "flex", justifyContent: "center", opacity: ease(t, 1.2, 0.6) }}>{cta}</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1350, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: ease(t, 1.6, 0.6) }}>
        <svg width={70} height={70} viewBox="0 0 64 64"><path d="M6.5 7H26.5V9.2C22.4 9.3 21 11.5 21 16.6V47.4C21 52.5 22.4 54.7 26.5 54.8V57H6.5V54.8C10.6 54.7 12 52.5 12 47.4V16.6C12 11.5 10.6 9.3 6.5 9.2V7Z" fill={C.paper} /><path d="M37.5 7H57.5V9.2C53.4 9.3 52 11.5 52 16.6V47.4C52 52.5 53.4 54.7 57.5 54.8V57H37.5V54.8C41.6 54.7 43 52.5 43 47.4V16.6C43 11.5 41.6 9.3 37.5 9.2V7Z" fill={C.paper} /><path d="M12 21.4C13.2 26.2 16.5 28.8 21 28.8H43C47.5 28.8 50.8 26.2 52 21.4V42.2C50.8 37.4 47.5 34.8 43 34.8H21C16.5 34.8 13.2 37.4 12 42.2V21.4Z" fill={GOLD} /></svg>
        <span style={{ fontFamily: SERIF, fontSize: 60, fontWeight: 480, letterSpacing: ".03em", color: C.paper }}>HAMLET.</span>
      </div>
      {fine && <div style={{ position: "absolute", left: 90, right: 90, bottom: 110, textAlign: "center", fontFamily: SANS, fontSize: 24, color: "rgba(236,233,225,0.6)", opacity: ease(t, 1.8, 0.6) }}>{fine}</div>}
    </Stage>
  );
};

export const GoldButton: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ background: GOLD, color: C.ink, borderRadius: 999, padding: "30px 60px", fontFamily: SANS, fontWeight: 800, fontSize: 44 }}>{children}</div>
);

export { C, SANS, SERIF };
