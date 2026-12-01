import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";

/* "Welcome to December" partner flyer. Formats: feed 1080×1350, story 1080×1920, a4 1240×1754 (rendered at 2× for print). */

const GOLD = "#e2be6e";
type Format = "feed" | "story" | "a4";

const Sparkle: React.FC<{ x: number; y: number; s: number; o?: number }> = ({ x, y, s, o = 1 }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" style={{ position: "absolute", left: x, top: y, opacity: o }}>
    <path d="M20 0 C21.5 13 27 18.5 40 20 C27 21.5 21.5 27 20 40 C18.5 27 13 21.5 0 20 C13 18.5 18.5 13 20 0Z" fill={GOLD} />
  </svg>
);

const Who: React.FC<{ title: string; line: string; size: number }> = ({ title, line, size }) => (
  <div style={{ flex: 1, background: "rgba(255,255,255,0.06)", border: "2px solid rgba(226,190,110,0.45)", borderRadius: 22, padding: `${size * 0.7}px ${size * 0.75}px` }}>
    <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: size * 1.05, color: GOLD, marginBottom: size * 0.35 }}>{title}</div>
    <div style={{ fontFamily: SANS, fontSize: size * 0.92, lineHeight: 1.35, color: C.paper }}>{line}</div>
  </div>
);

export const DecemberFlyer: React.FC<{ format: Format }> = ({ format }) => {
  const story = format === "story", a4 = format === "a4";
  const W = a4 ? 1240 : 1080;
  const pad = a4 ? 90 : 72;
  const base = a4 ? 30 : story ? 30 : 26; // body text unit
  const photoH = story ? 760 : a4 ? 640 : 470;
  return (
    <AbsoluteFill style={{ background: "#08111f", overflow: "hidden" }}>
      {/* photo band */}
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: photoH, overflow: "hidden" }}>
        <Img src={staticFile("img/hamlet-lagos-hero-1280.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 60%" }} />
        <AbsoluteFill style={{ background: "#08111f", opacity: 0.62 }} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: photoH * 0.45, background: "#08111f", opacity: 0.55 }} />
      </div>
      {/* sparkles */}
      <Sparkle x={W - pad - 90} y={pad + 20} s={70} />
      <Sparkle x={W - pad - 170} y={pad + 120} s={34} o={0.8} />
      <Sparkle x={W - pad - 40} y={pad + 170} s={24} o={0.7} />
      <Sparkle x={pad + 10} y={photoH - 80} s={30} o={0.6} />
      {/* frame */}
      <div style={{ position: "absolute", inset: a4 ? 34 : 26, border: `2px solid rgba(226,190,110,0.55)`, borderRadius: 28, pointerEvents: "none" }} />

      <div style={{ position: "absolute", left: pad, right: pad, top: pad, bottom: pad, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark stem={C.paper} bar={GOLD} size={a4 ? 64 : 54} />
          <span style={{ fontFamily: SERIF, fontSize: a4 ? 46 : 40, fontWeight: 480, letterSpacing: ".02em", color: C.paper }}>HAMLET.</span>
        </div>

        <div style={{ marginTop: story ? 130 : a4 ? 170 : 90 }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: base * 1.15, color: GOLD, letterSpacing: "0.04em" }}>For property owners, managers and agents</div>
          <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: story ? 150 : a4 ? 150 : 128, lineHeight: 0.95, letterSpacing: "-0.035em", color: C.paper, marginTop: 14 }}>
            Welcome to<br /><span style={{ color: GOLD }}>December.</span>
          </div>
        </div>

        <div style={{ marginTop: story ? 70 : a4 ? 110 : 34, fontFamily: SANS, fontSize: base * 1.45, lineHeight: 1.35, color: C.paper, fontWeight: 600 }}>
          List your property on HAMLET today and get ready for December guests.
        </div>

        <div style={{ display: "flex", gap: 16, marginTop: story ? 40 : a4 ? 46 : 30, flexDirection: story ? "column" : "row" }}>
          <Who title="Owners" line="List your home. Choose who stays." size={base} />
          <Who title="Managers" line="Every property in one workspace." size={base} />
          <Who title="Agents" line="Share verified stays with your own link." size={base} />
        </div>

        <div style={{ marginTop: story ? 40 : a4 ? 46 : 28, fontFamily: SANS, fontSize: base * 1.05, color: "rgba(236,233,225,0.9)", lineHeight: 1.45 }}>
          <span style={{ color: GOLD, fontWeight: 800 }}>Listing is quick: </span>write a brief, Horatio fills the form, add photos, submit. Every listing is checked before it goes live, so list early.
        </div>

        <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: a4 ? 40 : 30, background: C.paper, borderRadius: 26, padding: a4 ? 34 : 26 }}>
          <Img src={staticFile("img/qr-december-partners.png")} style={{ width: a4 ? 230 : story ? 220 : 170, height: a4 ? 230 : story ? 220 : 170, borderRadius: 10 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: SERIF, fontSize: a4 ? 64 : story ? 60 : 52, lineHeight: 1, color: C.ink, letterSpacing: "-0.02em" }}>List today.</div>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: base * 1.2, color: C.ink, marginTop: 12 }}>hamlet.rest/partners/apply</div>
            <div style={{ fontFamily: SANS, fontSize: base * 0.85, color: C.muted, marginTop: 8 }}>Scan to partner with HAMLET</div>
          </div>
        </div>
        {(a4 || story) && <div style={{ marginTop: 22, fontFamily: SANS, fontSize: base * 0.7, color: "rgba(236,233,225,0.6)", textAlign: "center" }}>Commission and referral rewards apply to eligible, completed bookings under HAMLET's partner rules.</div>}
      </div>
    </AbsoluteFill>
  );
};
