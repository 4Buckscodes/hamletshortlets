import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Badge, Btn, Tick } from "../explain/ui";
import { C, Device3D, FilmEnd, GOLD, GoldButton, NIGHT, Plate, Reveal, SANS, SERIF, Stage, Stamp, Sweep, ease, sway } from "./kit";
import { seg, E, clamp } from "../anim";

const VID = "filmStory";

/* Screen pieces */
const FeedPost = () => (
  <div>
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <div style={{ width: 52, height: 52, borderRadius: 26, background: "#d9d2c3" }} />
      <div><div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 24, color: C.ink }}>lekki_luxury_stays</div><div style={{ fontFamily: SANS, fontSize: 20, color: C.muted }}>Sponsored</div></div>
    </div>
    <div style={{ height: 470, borderRadius: 14, overflow: "hidden" }}><Img src={staticFile("img/penthouse.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
    <div style={{ marginTop: 16, fontFamily: SANS, fontSize: 24, lineHeight: 1.4, color: C.ink }}><b>lekki_luxury_stays</b> Luxury 2-bed, sea view 🔥 Available this weekend. DM to book.</div>
  </div>
);

const Chat: React.FC<{ t: number; showReply?: boolean }> = ({ t }) => {
  const typing = t > 0.2 && t < 1.0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 10 }}>
      <div style={{ alignSelf: "flex-end", maxWidth: 380, background: "#d9fdd3", borderRadius: "22px 22px 6px 22px", padding: "16px 20px", fontFamily: SANS, fontSize: 26, color: "#1b1b1b" }}>Hi, is the Lekki flat free this weekend?</div>
      <div style={{ alignSelf: "flex-start", maxWidth: 400, background: "#fff", borderRadius: "22px 22px 22px 6px", padding: "16px 20px", fontFamily: SANS, fontSize: 26, color: "#1b1b1b" }}>Yes o. Sea view, 2 bedrooms 👌</div>
      {typing && <div style={{ alignSelf: "flex-start", background: "#fff", borderRadius: 22, padding: "16px 22px", fontFamily: SANS, fontSize: 26, color: "#888" }}>typing…</div>}
      {t >= 1.0 && <div style={{ alignSelf: "flex-start", maxWidth: 420, background: "#fff", borderRadius: "22px 22px 22px 6px", padding: "16px 20px", fontFamily: SANS, fontSize: 28, fontWeight: 700, color: "#1b1b1b", border: "3px solid #d9604f", scale: String(0.9 + 0.1 * ease(t, 1.0, 0.3)) }}>Send ₦150,000 deposit to confirm 🙏</div>}
    </div>
  );
};

const Transfer: React.FC<{ t: number }> = ({ t }) => {
  const sent = t > 0.75;
  return (
    <div style={{ paddingTop: 40, textAlign: "center" }}>
      <div style={{ fontFamily: SANS, fontSize: 26, color: C.muted }}>Transfer to</div>
      <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 32, color: C.ink, marginTop: 6 }}>Personal account ••• 4471</div>
      <div style={{ fontFamily: SERIF, fontSize: 96, color: C.ink, marginTop: 30 }}>₦150,000</div>
      <div style={{ marginTop: 50 }}>{sent ? <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 36, color: C.ok }}>✓ Sent</div> : <Btn label="Slide to send →" size={28} />}</div>
    </div>
  );
};

/* 0. Friday night: the feed post */
const S0 = () => {
  const t = useSec();
  return (
    <Stage spot={[50, 50]}>
      <Stamp at={0}>FRIDAY · 9:14 PM</Stamp>
      <Device3D y={300} rx={sway(t, 8, 2)} ry={sway(t, -14, 3, 0.4)} scale={0.92 + 0.08 * ease(t, 0, 3)}><FeedPost /></Device3D>
    </Stage>
  );
};

/* 1. Sea view. Two bedrooms. Just one condition. */
const S1 = () => {
  const t = useSec();
  return (
    <AbsoluteFill>
      <Plate src="penthouse.jpg" dim={0.45} from={1.25} to={1.08} dur={3.4} />
      <Reveal text="Sea view." at={0.05} top={500} size={130} />
      <Reveal text="Two bedrooms." at={0.9} top={650} size={130} />
      <Reveal text="Just *one *condition." at={1.8} top={1080} size={96} />
      <AbsoluteFill style={{ background: NIGHT, opacity: 0.4 * ease(t, 1.8, 1) }} />
    </AbsoluteFill>
  );
};

/* 2. The deposit request */
const S2 = () => {
  const t = useSec();
  return (
    <Stage light="rgba(217,96,79,0.14)">
      <Device3D y={280} rx={4} ry={sway(t, 10, 2)} screenBg="#efe7dc" scale={1.02}><Chat t={t} /></Device3D>
    </Stage>
  );
};

/* 3. So she does. */
const S3 = () => {
  const t = useSec();
  return (
    <Stage light="rgba(255,255,255,0.05)">
      <Device3D y={280} rx={2} ry={sway(t, -6, 1)} scale={1}><Transfer t={t} /></Device3D>
      <AbsoluteFill style={{ background: "#000", opacity: 0.55 * ease(t, 0.9, 0.5) }} />
    </Stage>
  );
};

/* 4. Saturday: locked gate, number switched off */
const S4 = () => {
  const t = useSec();
  const call = t > 2.4;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Plate src="exterior-1.jpg" dim={0.62} from={1.05} to={1.15} dur={5} />
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: 0.9 * ease(t, 0.8, 0.6) }}>
        {[...Array(9)].map((_, i) => <rect key={i} x={80 + i * 115} y={-20} width={22} height={1960} fill="#11151c" />)}
        <rect x={0} y={520} width={1080} height={26} fill="#11151c" />
        <rect x={0} y={1380} width={1080} height={26} fill="#11151c" />
      </svg>
      <Stamp at={0} top={170} color="#d9604f">SATURDAY · 2:40 PM</Stamp>
      <Reveal text="The gate is locked." at={1.0} top={300} size={92} />
      {call && (
        <div style={{ position: "absolute", left: 120, right: 120, top: 1060, background: "rgba(10,12,18,0.92)", borderRadius: 30, padding: "34px 40px", textAlign: "center", opacity: ease(t, 2.4, 0.4) }}>
          <div style={{ fontFamily: SANS, fontSize: 28, color: "#9aa3b2" }}>Calling Lekki Luxury Stays…</div>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, color: C.paper, marginTop: 16, lineHeight: 1.35 }}>“The number you have dialled is switched off.”</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/* 5. The flat was never his to let. */
const S5 = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Reveal text="The flat was never" at={0.15} top={760} size={96} stagger={0.12} />
    <Reveal text="*his *to *let." at={0.75} top={870} size={96} stagger={0.14} />
  </AbsoluteFill>
);

/* 6. Rewind: the same Friday, on HAMLET */
const S6 = () => {
  const t = useSec();
  const rew = clamp(t / 1.0);
  const flick = rew < 1 ? (Math.floor(t * 24) % 2 ? 0.25 : 0.05) : 0;
  return (
    <Stage spot={[50, 45]}>
      {rew < 1 && <AbsoluteFill style={{ opacity: 0.5 * (1 - rew) }}><Plate src="penthouse.jpg" dim={0.6} from={1.3 - rew * 0.3} to={1.3 - rew * 0.3} /></AbsoluteFill>}
      <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, rgba(255,255,255,${flick}) 0 2px, transparent 2px 7px)` }} />
      <Stamp at={0.9} top={560}>FRIDAY · 9:14 PM</Stamp>
      <div style={{ position: "absolute", left: 0, right: 0, top: 700, textAlign: "center", opacity: ease(t, 1.1, 0.6), filter: `blur(${(1 - ease(t, 1.1, 0.6)) * 12}px)` }}>
        <Sweep at={1.6} style={{ display: "inline-block", padding: "0 20px" }}>
          <span style={{ fontFamily: SERIF, fontSize: 150, color: C.paper, letterSpacing: "-0.03em" }}>On <span style={{ color: GOLD }}>HAMLET.</span></span>
        </Sweep>
      </div>
    </Stage>
  );
};

/* 7. Already visited: verified listing with checks */
const S7 = () => {
  const t = useSec();
  const checks = ["Who owns it", "Who can let it", "Photos are real", "Visited on site"];
  return (
    <Stage>
      <Device3D y={260} rx={6} ry={sway(t, -12, 3, 0.4)} screenBg="#fff">
        <div style={{ height: 380, borderRadius: 14, overflow: "hidden", position: "relative" }}>
          <Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", left: 14, top: 14, opacity: ease(t, 0.5, 0.4) }}><Badge size={22}>✓ Verified by HAMLET</Badge></div>
        </div>
        <div style={{ fontFamily: SERIF, fontSize: 36, color: C.ink, margin: "18px 0 8px" }}>2-bed, Lekki Phase 1</div>
        {checks.map((c, i) => (
          <div key={c} style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 0", borderBottom: `2px solid ${C.line}` }}>
            <Tick p={seg(t, 1.0 + i * 0.9, 0.4)} size={46} />
            <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 28, color: C.ink, opacity: 0.35 + 0.65 * seg(t, 1.0 + i * 0.9, 0.3) }}>{c}</span>
          </div>
        ))}
      </Device3D>
    </Stage>
  );
};

/* 8. Request: nothing charged */
const S8 = () => {
  const t = useSec();
  return (
    <Stage>
      <Device3D y={280} rx={4} ry={sway(t, 12, 2)} screenBg="#fff">
        <div style={{ paddingTop: 30 }}>
          <div style={{ fontFamily: SERIF, fontSize: 44, color: C.ink }}>Request sent</div>
          <div style={{ fontFamily: SANS, fontSize: 26, color: C.muted, marginTop: 8 }}>Fri – Sun · 2 guests</div>
          <div style={{ marginTop: 60, textAlign: "center", fontFamily: SANS, fontSize: 28, color: C.muted }}>Charged now</div>
          <div style={{ textAlign: "center", fontFamily: SERIF, fontSize: 190, color: C.ok, scale: String(0.85 + 0.15 * ease(t, 0.8, 0.5)) }}>₦0</div>
        </div>
      </Device3D>
    </Stage>
  );
};

/* 9. Host accepts, pays through Paystack */
const S9 = () => {
  const t = useSec();
  const paid = t > 2.6;
  return (
    <Stage>
      <Device3D y={280} rx={4} ry={sway(t, -10, 2)} screenBg="#fff">
        <div style={{ paddingTop: 20 }}>
          <div style={{ background: C.ok, color: "#fff", borderRadius: 16, padding: "18px 22px", fontFamily: SANS, fontWeight: 800, fontSize: 28, opacity: ease(t, 0.2, 0.4) }}>✓ The host said yes</div>
          <div style={{ marginTop: 36, border: `3px solid ${C.line}`, borderRadius: 18, padding: 22, opacity: ease(t, 1.0, 0.4) }}>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 24, color: C.muted }}>Secure checkout · Paystack</div>
            <div style={{ fontFamily: SANS, fontSize: 28, color: C.ink, margin: "16px 0 20px" }}>•••• •••• •••• 4242</div>
            <Btn label="Pay in HAMLET" doneAt={2.6} done="Payment verified" size={28} />
          </div>
          {paid && <div style={{ marginTop: 26, opacity: ease(t, 2.8, 0.4) }}><Badge bg={GOLD} fg={C.ink} size={28}>Stay confirmed</Badge></div>}
        </div>
      </Device3D>
    </Stage>
  );
};

/* 10. Only then: address and gate code appear */
const S10 = () => {
  const t = useSec();
  const open = t > 1.0;
  const code = "4819";
  return (
    <Stage light="rgba(226,190,110,0.22)">
      <Device3D y={280} rx={4} ry={sway(t, 8, 2)} screenBg="#fff" glow={ease(t, 1.0, 0.6)}>
        <div style={{ paddingTop: 30 }}>
          <Badge bg={open ? C.ok : C.ink} size={24}>{open ? "Unlocked · stay confirmed" : "Locked until confirmed"}</Badge>
          <div style={{ marginTop: 40, fontFamily: SANS, fontWeight: 700, fontSize: 24, color: C.muted }}>Exact address</div>
          <div style={{ marginTop: 10, height: 44, width: open ? "92%" : "70%", borderRadius: 10, background: open ? "#f1e7cf" : C.ink }}>{open && <span style={{ display: "block", padding: "6px 14px", fontFamily: SANS, fontSize: 26, color: C.ink, opacity: ease(t, 1.1, 0.4) }}>Shown in your account</span>}</div>
          <div style={{ marginTop: 40, fontFamily: SANS, fontWeight: 700, fontSize: 24, color: C.muted }}>Gate code</div>
          <div style={{ marginTop: 12, display: "flex", gap: 14 }}>
            {code.split("").map((d, i) => <div key={i} style={{ width: 90, height: 110, borderRadius: 16, background: open ? GOLD : C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontSize: 64, color: C.ink }}>{t > 1.3 + i * 0.15 ? d : ""}</div>)}
          </div>
          <div style={{ marginTop: 26, fontFamily: SANS, fontSize: 20, color: C.muted }}>Illustrative code</div>
        </div>
      </Device3D>
    </Stage>
  );
};

/* 11. The door opens */
const S11 = () => {
  const t = useSec();
  const o = seg(t, 0.4, 2.2, E.inOut);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Stamp at={0} top={170}>SATURDAY · 2:40 PM</Stamp>
      <div style={{ position: "absolute", left: 540 - (260 + o * 280), top: 480 - o * 480, width: (260 + o * 280) * 2, height: 980 + o * 960, overflow: "hidden" }}>
        <Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(1.3 - o * 0.3) }} />
      </div>
      <div style={{ position: "absolute", left: 280, top: 480, width: 520 * (1 - o), height: 980, background: "#2a2118", transformOrigin: "left", opacity: 1 - o }} />
    </AbsoluteFill>
  );
};

export const StoryFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [
    { at: 0.1, name: "glass", vol: 0.25 },
    { at: at(2, 0.2), name: "notify", vol: 0.35 }, { at: at(2, 1.0), name: "notify", vol: 0.45 },
    { at: at(3, 0.75), name: "tap", vol: 0.5 },
    { at: at(4, 0.8), name: "door", vol: 0.5 }, { at: at(4, 2.4), name: "buzz", vol: 0.3 },
    { at: at(6), name: "rewind", vol: 0.6 }, { at: at(6, 1.1), name: "glass", vol: 0.4 },
    ...[0, 1, 2, 3].map((i) => ({ at: at(7, 1.0 + i * 0.9), name: "tap", vol: 0.3 })),
    { at: at(8, 0.8), name: "chime", vol: 0.3 }, { at: at(9, 0.2), name: "notify", vol: 0.35 }, { at: at(9, 2.6), name: "chime", vol: 0.35 },
    { at: at(10, 1.0), name: "lock", vol: 0.5 }, { at: at(11, 0.4), name: "door", vol: 0.55 },
  ];
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <Beats vid={VID}>
        {[<S0 />, <S1 />, <S2 />, <S3 />, <S4 />, <S5 />, <S6 />, <S7 />, <S8 />, <S9 />, <S10 />, <S11 />,
          <FilmEnd a="Book Lagos" b="without the gamble." cta={<GoldButton>Find your stay · hamlet.rest</GoldButton>} fine="A dramatisation. Names, chats and amounts are illustrative." />]}
      </Beats>
      <Captions vid={VID} until={L[12].start - 0.12} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.55} />
    </AbsoluteFill>
  );
};
