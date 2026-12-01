import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, Mark, SANS, SERIF } from "../brand";

/* Instagram feed posts, 1080 × 1350 (4:5). Grid order 1–9 reads left to right, top to bottom. */

const GOLD = "#e2be6e";
type Tone = "dark" | "light" | "photo";

const Footer: React.FC<{ tone: Tone; right?: string }> = ({ tone, right = "hamlet.rest" }) => {
  const fg = tone === "light" ? C.ink : C.paper;
  return (
    <div style={{ position: "absolute", left: 80, right: 80, bottom: 70, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Mark stem={fg} bar={tone === "light" ? C.gold : GOLD} size={56} />
        <span style={{ fontFamily: SERIF, fontSize: 42, fontWeight: 480, letterSpacing: ".02em", color: fg }}>HAMLET.</span>
      </div>
      <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 30, color: fg, opacity: 0.85 }}>{right}</span>
    </div>
  );
};

const Kicker: React.FC<{ children: React.ReactNode; tone: Tone }> = ({ children, tone }) => (
  <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, letterSpacing: "0.02em", color: tone === "light" ? C.gold : GOLD, marginBottom: 22 }}>{children}</div>
);

const Head: React.FC<{ a: string; b?: string; tone: Tone; size?: number }> = ({ a, b, tone, size = 118 }) => (
  <div style={{ fontFamily: SERIF, fontWeight: 440, fontSize: size, lineHeight: 0.98, letterSpacing: "-0.035em", color: tone === "light" ? C.ink : C.paper }}>
    {a}{b && <><br /><span style={{ color: tone === "light" ? C.gold : GOLD }}>{b}</span></>}
  </div>
);

const Photo: React.FC<{ src: string; dim?: number; pos?: string }> = ({ src, dim = 0.45, pos = "50% 50%" }) => (
  <AbsoluteFill>
    <Img src={staticFile(`img/${src}`)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos }} />
    <AbsoluteFill style={{ background: "#060d1a", opacity: dim }} />
  </AbsoluteFill>
);

const Check: React.FC<{ label: string; tone: Tone }> = ({ label, tone }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 24, padding: "22px 0", borderBottom: `2px solid ${tone === "light" ? C.line : "rgba(255,255,255,0.14)"}` }}>
    <div style={{ width: 64, height: 64, borderRadius: 32, background: C.ok, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={38} height={38} viewBox="0 0 40 40"><path d="M8 21 L17 30 L33 11" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
    <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 44, color: tone === "light" ? C.ink : C.paper }}>{label}</span>
  </div>
);

const Pill: React.FC<{ children: React.ReactNode; bg?: string; fg?: string; size?: number }> = ({ children, bg = GOLD, fg = C.ink, size = 34 }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, background: bg, color: fg, fontFamily: SANS, fontWeight: 700, fontSize: size, padding: "16px 30px", borderRadius: 999 }}>{children}</span>
);

const Fine: React.FC<{ children: React.ReactNode; tone: Tone; bottom?: number }> = ({ children, tone, bottom = 160 }) => (
  <div style={{ position: "absolute", left: 80, right: 80, bottom, fontFamily: SANS, fontSize: 24, lineHeight: 1.35, color: tone === "light" ? C.muted : "rgba(236,233,225,0.72)" }}>{children}</div>
);

/* 1 · Guests · brand hero (photo) */
const P1 = () => (
  <AbsoluteFill>
    <Photo src="hero-sample-living.jpg" dim={0.52} />
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="photo">Shortlets & stays in Lagos</Kicker>
      <Head a="Thoughtful stays." b="Better nights." tone="photo" size={126} />
    </div>
    <div style={{ position: "absolute", left: 80, bottom: 190 }}><Pill>Every home visited before it goes live</Pill></div>
    <Footer tone="photo" />
  </AbsoluteFill>
);

/* 2 · Guests · request first (light) */
const P2 = () => (
  <AbsoluteFill style={{ background: C.paper }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="light">How booking works</Kicker>
      <Head a="Pay nothing until" b="the host says yes." tone="light" size={104} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, top: 560 }}>
      {[["1", "Send a request", "Nothing is charged"], ["2", "The host accepts", "You get 48 hours to pay"], ["3", "Pay through Paystack", "Then your stay is confirmed"]].map(([n, a, b]) => (
        <div key={n} style={{ display: "flex", gap: 30, alignItems: "center", padding: "24px 0", borderBottom: `2px solid ${C.line}` }}>
          <div style={{ width: 92, height: 92, borderRadius: 24, background: C.ink, color: GOLD, fontFamily: SERIF, fontSize: 56, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n}</div>
          <div>
            <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 44, color: C.ink }}>{a}</div>
            <div style={{ fontFamily: SANS, fontSize: 32, color: C.muted, marginTop: 4 }}>{b}</div>
          </div>
        </div>
      ))}
    </div>
    <Footer tone="light" />
  </AbsoluteFill>
);

/* 3 · Guests · "Is there light?" (dark) */
const P3 = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="dark">The Lagos question</Kicker>
      <Head a="“Is there light?”" b="We checked." tone="dark" size={124} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, top: 560 }}>
      <Check label="Backup power" tone="dark" />
      <Check label="Photos match the home" tone="dark" />
      <Check label="Address confirmed" tone="dark" />
    </div>
    <Fine tone="dark" bottom={190}>Checked on site before any listing goes live.</Fine>
    <Footer tone="dark" />
  </AbsoluteFill>
);

/* 4 · Owners · your rules (dark) */
const P4 = () => (
  <AbsoluteFill style={{ background: "#0b1426" }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="dark">For property owners</Kicker>
      <Head a="Your home." b="Your rules." tone="dark" size={140} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, top: 560 }}>
      <Check label="Accept or decline every request" tone="dark" />
      <Check label="Guests pay before it's confirmed" tone="dark" />
      <Check label="Address private until paid" tone="dark" />
      <Check label="Refundable caution deposit" tone="dark" />
    </div>
    <Footer tone="dark" right="List your property" />
  </AbsoluteFill>
);

/* 5 · Owners · brand promise (photo) */
const P5 = () => (
  <AbsoluteFill>
    <Photo src="hero-sample-bedroom.jpg" dim={0.55} />
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="photo">Got a home in Lagos?</Kicker>
      <Head a="Better stays." b="Brighter returns." tone="photo" size={124} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, bottom: 190 }}>
      <div style={{ fontFamily: SANS, fontSize: 36, lineHeight: 1.4, color: C.paper, marginBottom: 26 }}>Fill empty nights with verified guests. Our service fee goes on top of your price, not out of it.</div>
      <Pill>List your property</Pill>
    </div>
    <Footer tone="photo" right="hamlet.rest/partners/apply" />
  </AbsoluteFill>
);

/* 6 · Owners & managers · Horatio (light) */
const P6 = () => (
  <AbsoluteFill style={{ background: C.paper }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="light">Meet Horatio, your AI listing assistant</Kicker>
      <Head a="Write a brief." b="Horatio fills the form." tone="light" size={96} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, top: 520, background: "#fbf7ec", border: `4px solid ${GOLD}`, borderRadius: 30, padding: 36 }}>
      <div style={{ fontFamily: SANS, fontSize: 32, lineHeight: 1.45, color: C.ink, background: "#fff", border: `3px solid ${C.line}`, borderRadius: 18, padding: 26 }}>
        2-bedroom apartment in Lekki Phase 1 with 2 bathrooms, inverter backup, Wi-Fi, and parking. Sleeps 4.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
        {["Title", "Area", "2 bed · 2 bath", "Sleeps 4", "Amenities", "Rate"].map((f) => <Pill key={f} bg={C.ink} fg={C.paper} size={28}>✓ {f}</Pill>)}
      </div>
    </div>
    <Fine tone="light" bottom={190}>Add photos from your phone and submit. Every listing is checked by HAMLET before it goes live.</Fine>
    <Footer tone="light" right="List with Horatio" />
  </AbsoluteFill>
);

/* 7 · Property managers · one workspace (light) */
const P7 = () => (
  <AbsoluteFill style={{ background: C.sand }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="light">For property managers</Kicker>
      <Head a="One workspace." b="Every property." tone="light" size={118} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, top: 520, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
      {[["penthouse.jpg", "2 requests"], ["duplex.jpg", "Calendar updated"], ["studio-1.jpg", "Confirmed"], ["living-1.jpg", "New request"]].map(([img, s]) => (
        <div key={img} style={{ position: "relative", height: 250, borderRadius: 20, overflow: "hidden" }}>
          <Img src={staticFile(`img/${img}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", left: 14, bottom: 14 }}><Pill bg={C.paper} fg={C.ink} size={24}>{s}</Pill></div>
        </div>
      ))}
    </div>
    <Fine tone="light" bottom={190}>Add each property with the owner's signed mandate. Requests, calendars and bookings in one place.</Fine>
    <Footer tone="light" right="Add your first property" />
  </AbsoluteFill>
);

/* 8 · Agents · share and get credited (dark) */
const P8 = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="dark">For agents</Kicker>
      <Head a="Share verified stays." b="Get credited." tone="dark" size={104} />
    </div>
    <div style={{ position: "absolute", left: 150, right: 150, top: 500, background: C.paper, borderRadius: 30, overflow: "hidden", boxShadow: "0 30px 70px rgba(0,0,0,0.45)", rotate: "-2deg" }}>
      <div style={{ height: 300 }}><Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
      <div style={{ padding: 28 }}>
        <div style={{ fontFamily: SERIF, fontSize: 44, color: C.ink }}>Lekki Phase 1 · 2-bed</div>
        <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 12 }}><Mark stem={C.ink} bar={C.gold} size={34} /><span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 26, color: C.ink }}>Shared by you · your tracked link</span></div>
      </div>
    </div>
    <Fine tone="dark" bottom={160}>Commission applies to completed, non-refunded bookings attributed to you under HAMLET's partner rules.</Fine>
    <Footer tone="dark" right="Start sharing" />
  </AbsoluteFill>
);

/* 9 · Diaspora · December (photo) */
const P9 = () => (
  <AbsoluteFill>
    <Photo src="hamlet-lagos-hero-1280.jpg" dim={0.6} />
    <div style={{ position: "absolute", left: 80, right: 80, top: 110 }}>
      <Kicker tone="photo">London → Lagos · December</Kicker>
      <Head a="Home for" b="December?" tone="photo" size={150} />
    </div>
    <div style={{ position: "absolute", left: 80, right: 80, bottom: 190 }}>
      <div style={{ fontFamily: SANS, fontSize: 38, lineHeight: 1.4, color: C.paper, marginBottom: 26 }}>Book a verified Lagos stay before you land. See prices in £ or $. Pay once the host says yes.</div>
      <Pill>Find your stay · hamlet.rest</Pill>
    </div>
    <Fine tone="photo" bottom={140}>Prices in USD/GBP are a guide; you're charged in naira.</Fine>
    <Footer tone="photo" right="@hamletrest" />
  </AbsoluteFill>
);

const ALL = [P1, P2, P3, P4, P5, P6, P7, P8, P9];
export const Post: React.FC<{ n: number }> = ({ n }) => {
  const P = ALL[n - 1];
  return <P />;
};
