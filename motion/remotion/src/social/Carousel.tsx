import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";
import { CAROUSELS, Slide } from "./carousels";

/* One carousel slide, 1080 × 1350. Props pick the carousel and the slide. */

const GOLD = "#e2be6e";
const RED = "#d9604f";

const palette = (dark: boolean) => ({
  bg: dark ? C.ink : C.paper,
  fg: dark ? C.paper : C.ink,
  sub: dark ? "rgba(236,233,225,0.8)" : C.muted,
  accent: dark ? GOLD : C.gold,
  line: dark ? "rgba(255,255,255,0.14)" : C.line,
  card: dark ? "rgba(255,255,255,0.06)" : "#ffffff",
});

const Header: React.FC<{ dark: boolean; i: number; n: number }> = ({ dark, i, n }) => {
  const p = palette(dark);
  return (
    <div style={{ position: "absolute", left: 80, right: 80, top: 70, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Mark stem={p.fg} bar={dark ? GOLD : C.gold} size={46} />
        <span style={{ fontFamily: SERIF, fontSize: 34, fontWeight: 480, letterSpacing: ".02em", color: p.fg }}>HAMLET.</span>
      </div>
      <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 28, color: p.sub }}>{i} / {n}</span>
    </div>
  );
};

const Dots: React.FC<{ dark: boolean; i: number; n: number }> = ({ dark, i, n }) => {
  const p = palette(dark);
  return (
    <div style={{ position: "absolute", left: 80, bottom: 80, display: "flex", gap: 10 }}>
      {[...Array(n)].map((_, k) => <div key={k} style={{ width: k + 1 === i ? 44 : 14, height: 14, borderRadius: 7, background: k + 1 === i ? p.accent : p.line }} />)}
    </div>
  );
};

const Swipe: React.FC<{ dark: boolean; label?: string }> = ({ dark, label = "Swipe" }) => {
  const p = palette(dark);
  return (
    <div style={{ position: "absolute", right: 80, bottom: 66, display: "flex", alignItems: "center", gap: 14, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: p.fg }}>
      {label}
      <svg width={64} height={30} viewBox="0 0 64 30"><path d="M2 15 H58 M44 3 L60 15 L44 27" stroke={p.accent} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  );
};

const Cover: React.FC<{ s: Extract<Slide, { kind: "cover" }>; i: number; n: number }> = ({ s, i, n }) => (
  <AbsoluteFill style={{ background: "#08111f" }}>
    <Img src={staticFile(`img/${s.photo}`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
    <AbsoluteFill style={{ background: "#08111f", opacity: 0.58 }} />
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 700, background: "#08111f", opacity: 0.55 }} />
    <Header dark i={i} n={n} />
    <div style={{ position: "absolute", left: 80, right: 80, bottom: 220 }}>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 32, color: GOLD, marginBottom: 22 }}>{s.kicker}</div>
      <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: 122, lineHeight: 0.98, letterSpacing: "-0.035em", color: C.paper }}>
        {s.title}<br /><span style={{ color: GOLD }}>{s.accent}</span>
      </div>
      {s.sub && <div style={{ marginTop: 30, fontFamily: SANS, fontSize: 38, color: "rgba(236,233,225,0.9)" }}>{s.sub}</div>}
    </div>
    <Dots dark i={i} n={n} />
    <Swipe dark />
  </AbsoluteFill>
);

const Point: React.FC<{ s: Extract<Slide, { kind: "point" }>; dark: boolean; i: number; n: number }> = ({ s, dark, i, n }) => {
  const p = palette(dark);
  const tagColor = s.tone === "warn" ? RED : s.tone === "good" ? C.ok : p.accent;
  return (
    <AbsoluteFill style={{ background: p.bg }}>
      <Header dark={dark} i={i} n={n} />
      <div style={{ position: "absolute", left: 80, right: 80, top: 170, bottom: 160, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 40 }}>
          {s.n && <div style={{ width: 120, height: 120, borderRadius: 30, background: s.tone === "warn" ? RED : dark ? GOLD : C.ink, color: s.tone === "warn" ? "#fff" : dark ? C.ink : GOLD, fontFamily: SERIF, fontSize: 76, display: "flex", alignItems: "center", justifyContent: "center" }}>{s.n}</div>}
          {s.tag && <span style={{ display: "inline-block", padding: "12px 26px", borderRadius: 999, background: tagColor, color: "#fff", fontFamily: SANS, fontWeight: 800, fontSize: 30 }}>{s.tone === "warn" ? "⚠ " : s.tone === "good" ? "✓ " : ""}{s.tag}</span>}
        </div>
        <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: s.title.length > 30 ? 96 : 116, lineHeight: 1.0, letterSpacing: "-0.03em", color: p.fg }}>{s.title}</div>
        <div style={{ marginTop: 38, fontFamily: SANS, fontSize: 46, lineHeight: 1.4, color: p.sub }}>{s.body}</div>
        {s.bullets && (
          <div style={{ marginTop: 34 }}>
            {s.bullets.map((b) => (
              <div key={b} style={{ display: "flex", alignItems: "center", gap: 22, padding: "18px 0", borderBottom: `2px solid ${p.line}` }}>
                <div style={{ width: 52, height: 52, borderRadius: 26, background: C.ok, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg width={30} height={30} viewBox="0 0 40 40"><path d="M8 21 L17 30 L33 11" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 38, color: p.fg }}>{b}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Dots dark={dark} i={i} n={n} />
      <Swipe dark={dark} />
    </AbsoluteFill>
  );
};

const Cta: React.FC<{ s: Extract<Slide, { kind: "cta" }>; i: number; n: number }> = ({ s, i, n }) => (
  <AbsoluteFill style={{ background: "#08111f" }}>
    <div style={{ position: "absolute", inset: 26, border: "2px solid rgba(226,190,110,0.55)", borderRadius: 28 }} />
    <Header dark i={i} n={n} />
    <div style={{ position: "absolute", left: 80, right: 80, top: 330 }}>
      <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: 128, lineHeight: 0.98, letterSpacing: "-0.035em", color: C.paper }}>
        {s.title}<br /><span style={{ color: GOLD }}>{s.accent}</span>
      </div>
      <div style={{ marginTop: 40, fontFamily: SANS, fontSize: 42, lineHeight: 1.4, color: "rgba(236,233,225,0.85)" }}>{s.body}</div>
      <div style={{ marginTop: 60, display: "inline-block", background: GOLD, color: C.ink, borderRadius: 16, padding: "34px 58px", fontFamily: SANS, fontWeight: 800, fontSize: 46 }}>{s.button}</div>
      <div style={{ marginTop: 30, fontFamily: SANS, fontWeight: 700, fontSize: 44, color: C.paper }}>{s.url}</div>
    </div>
    {s.fine && <div style={{ position: "absolute", left: 80, right: 80, bottom: 150, fontFamily: SANS, fontSize: 25, lineHeight: 1.35, color: "rgba(236,233,225,0.65)" }}>{s.fine}</div>}
    <Dots dark i={i} n={n} />
    <div style={{ position: "absolute", right: 80, bottom: 70, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: GOLD }}>@hamletrest</div>
  </AbsoluteFill>
);

export const CarouselSlide: React.FC<{ c: number; s: number }> = ({ c, s }) => {
  const car = CAROUSELS[c];
  const slide = car.slides[s];
  const i = s + 1, n = car.slides.length;
  if (slide.kind === "cover") return <Cover s={slide} i={i} n={n} />;
  if (slide.kind === "cta") return <Cta s={slide} i={i} n={n} />;
  return <Point s={slide} dark={car.theme === "dark"} i={i} n={n} />;
};
