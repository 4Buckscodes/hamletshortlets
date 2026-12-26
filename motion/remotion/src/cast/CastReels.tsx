import React from "react";
import { AbsoluteFill } from "remotion";
import { C, SANS, SERIF } from "../brand";
import { E, seg } from "../anim";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { CaptionUntil } from "../videos/EmptyNights";
import { Bubble, Chip, Glass, Head, Shot, Tag, Tick, TickRow, EndOverlay, UrlBug, UrlCallout, beatLen, wt, wu } from "./kit";
import { TIMINGS } from "../vo/timings";

const total = (v: string) => TIMINGS[v].total;

/** Address card: locked, then unlocked on a word. */
const AddressCard: React.FC<{ at: number; top: number; unlockAt: number }> = ({ at, top, unlockAt }) => {
  const t = useSec();
  const u = seg(t, unlockAt, 0.5, E.back);
  return (
    <Glass top={top} left={70} right={70} at={at} light>
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <div style={{ width: 96, height: 96, borderRadius: 48, background: u > 0.5 ? C.ok : C.sand, display: "flex", alignItems: "center", justifyContent: "center", scale: String(0.9 + 0.1 * u) }}>
          {u > 0.5 ? <Tick p={1} size={60} /> : <svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke={C.ink} strokeWidth="4" strokeLinecap="round"><rect x="9" y="19" width="26" height="20" rx="4" /><path d="M14 19v-5a8 8 0 0116 0v5" /></svg>}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: SANS, fontSize: 30, color: C.muted, fontWeight: 600 }}>{u > 0.5 ? "Address unlocked" : "Exact address"}</div>
          <div style={{ fontFamily: SERIF, fontSize: 56, color: C.ink, letterSpacing: "-0.02em", filter: u > 0.5 ? "none" : "blur(9px)" }}>{u > 0.5 ? "Your arrival guide is ready" : "12 Example Street, Lekki"}</div>
        </div>
      </div>
      <div style={{ marginTop: 14, fontFamily: SANS, fontSize: 24, color: C.muted }}>Illustrative</div>
    </Glass>
  );
};

const Receipt: React.FC<{ top: number; a: number; b: number; c?: number }> = ({ top, a, b }) => {
  const t = useSec();
  const rowS = (at: number): React.CSSProperties => { const p = seg(t, at, 0.4); return { opacity: p, translate: `0 ${(1 - p) * 14}px` }; };
  return (
    <Glass top={top} left={70} right={70} at={a - 0.1} light pad="14px 44px">
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 44, padding: "26px 0", borderBottom: "2px solid rgba(14,31,59,.12)", ...rowS(a) }}><span>Request sent</span><b>₦0</b></div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 44, padding: "26px 0", ...rowS(b) }}><span>Host says yes</span><b style={{ color: C.ok }}>Now you pay</b></div>
    </Glass>
  );
};

/* ───────────────────────── 1 · Diaspora ───────────────────────── */
const VD = "castDiaspora";
export const CastDiaspora: React.FC = () => {
  const L = lines(VD); const T = total(VD); const D = (i: number) => beatLen(VD, i, T);
  const B0 = () => {
    const t = useSec(); const k = seg(t, wt(VD, 0, 3), 1.2, E.inOut);
    return (
      <Shot n={35} dur={D(0)} fg={[1, 1.09]} origin="50% 35%">
        <Head rows={[["You're in *London.*", 0.1], ["The flat is in *Lekki.*", wt(VD, 0, 3)]]} size={104} />
        <svg style={{ position: "absolute", left: 0, top: 1230, width: 1080, height: 200 }} viewBox="0 0 1080 200">
          <path d="M260 100 Q540 -20 820 100" fill="none" stroke={C.gold2} strokeWidth="6" strokeDasharray="4 18" strokeLinecap="round" pathLength={1} style={{ strokeDashoffset: 0 }} opacity={k} />
          <circle cx={260 + 560 * k} cy={100 - 110 * Math.sin(Math.PI * k) * 0.55} r="14" fill={C.gold2} opacity={k > 0 && k < 1 ? 1 : 0} />
        </svg>
        <Chip at={0.4} left={70} top={1180} size={40}>London</Chip>
        <Chip at={wt(VD, 0, 7)} right={70} top={1180} gold size={40}>Lekki</Chip>
      </Shot>
    );
  };
  const B1 = () => (
    <Shot n={35} dur={D(1)} fg={[1.22, 1.33]} origin="50% 30%" drift={[0, 0]} behind={<div style={{ position: "absolute", left: 0, right: 0, top: 150, textAlign: "center", fontFamily: SERIF, fontSize: 1150, lineHeight: 1, color: C.gold2, opacity: 0.2 }}>?</div>}>
      <Head rows={[["Who's checking it", 0.1], ["*for you?*", wt(VD, 1, 4)]]} size={104} />
    </Shot>
  );
  const B2 = () => (
    <Shot n={22} dur={D(2)} fg={[1, 1.07]}>
      <Head rows={[["Not a *cousin.*", 0.1], ["Not a stranger *on WhatsApp.*", wt(VD, 2, 3)]]} size={92} />
      <Tag text="Dramatisation" top={940} />
      <Bubble from="Cousin" text="It's fine, I know the agent" at={0.5} left={70} top={1010} size={38} />
      <Bubble from="Unknown number" text="Pay first. I'll send the address." at={wt(VD, 2, 5)} left={70} top={1200} size={38} />
    </Shot>
  );
  const B3 = () => (
    <Shot n={33} dur={D(3)} fg={[1, 1.07]}>
      <Head rows={[["Look for", 0.1], ["the *badge.*", wt(VD, 3, 6)]]} size={108} />
      <Glass top={1030} left={70} w={760} at={wt(VD, 3, 3)}>
        <div style={{ fontSize: 30, fontWeight: 700, color: C.gold2, letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 22 }}>Verified by HAMLET</div>
        <TickRow text="Visited in person" at={wt(VD, 3, 9)} />
        <TickRow text="Photos checked on-site" at={wt(VD, 3, 11)} />
      </Glass>
      <UrlCallout at={wu(VD, 3)} />
    </Shot>
  );
  const B4 = () => {
    const t = useSec();
    const row = (label: string, val: string, at: number, gold?: boolean) => { const p = seg(t, at, 0.45); return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 44, padding: "22px 0", opacity: p, translate: `0 ${(1 - p) * 16}px`, borderBottom: "2px solid rgba(255,255,255,.15)" }}><span>{label}</span><b style={{ color: gold ? C.gold2 : C.paper }}>{val}</b></div>); };
    return (
      <Shot n={21} dur={D(4)} fg={[1, 1.06]} origin="50% 35%">
        <Head rows={[["See it in *pounds.*", 0.1], ["Pay in *naira.*", wt(VD, 4, 6)]]} size={108} />
        <Glass top={1000} left={70} right={70} at={wt(VD, 4, 4)} pad="14px 44px">
          {row("Price shown as a guide", "£", wt(VD, 4, 5))}
          {row("You're charged in", "₦", wt(VD, 4, 9), true)}
          {row("Charged today", "₦0", wt(VD, 4, 13), true)}
        </Glass>
      </Shot>
    );
  };
  const B5 = () => (
    <Shot n={26} dur={D(5)} fg={[1, 1.07]} origin="50% 40%">
      <Head rows={[["The address *unlocks*", 0.1], ["when it's *confirmed.*", wt(VD, 5, 5)]]} size={100} />
      <AddressCard at={0.5} top={1010} unlockAt={wt(VD, 5, 9)} />
    </Shot>
  );
  const B6 = () => (
    <Shot n={29} dur={D(6)} fg={[1, 1.05]} shade="both" dim={0.05}><EndOverlay head={["Home for December.", "Without the gamble."]} size={86} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "tap", vol: 0.4 }, { at: L[0].start + wt(VD, 0, 3) - 0.12, name: "whoosh", vol: 0.35 }, { at: L[1].start, name: "impact", vol: 0.3 },
    { at: L[2].start + 0.5, name: "notify", vol: 0.4 }, { at: L[2].start + wt(VD, 2, 5) - 0.1, name: "notify", vol: 0.4 },
    { at: L[3].start + wt(VD, 3, 3) - 0.1, name: "stamp", vol: 0.4 },
    { at: L[4].start + wt(VD, 4, 9) - 0.1, name: "chime", vol: 0.3 }, { at: L[4].start + wt(VD, 4, 13) - 0.1, name: "ding", vol: 0.3 },
    { at: L[5].start + wt(VD, 5, 9) - 0.1, name: "lock", vol: 0.5 }, { at: L[5].start + wt(VD, 5, 9) + 0.1, name: "chime", vol: 0.4 },
    { at: L[6].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VD}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VD} until={L[6].start - 0.12} />
      <Soundtrack vid={VD} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 2 · Group chat ───────────────────────── */
const VG = "castGroupChat";
export const CastGroupChat: React.FC = () => {
  const L = lines(VG); const T = total(VG); const D = (i: number) => beatLen(VG, i, T);
  const B0 = () => (
    <Shot n={39} dur={D(0)} fg={[1, 1.09]} origin="50% 38%">
      <Head rows={[["The group chat", 0.1], ["is *on fire.*", wt(VG, 0, 3)]]} size={112} />
      <Bubble from="Tobi" text="Lekki?!" at={0.35} left={70} top={1040} size={44} maxW={420} />
      <Bubble text="I'm in" at={0.75} right={70} top={1150} me size={44} maxW={420} />
      <Bubble from="Kemi" text="Who's booking?" at={1.15} left={70} top={1290} size={44} maxW={560} />
    </Shot>
  );
  const B1 = () => (
    <Shot n={28} dur={D(1)} fg={[1, 1.05]} origin="50% 45%">
      <Head rows={[["Everyone wants *Lekki.*", 0.1], ["Nobody sends *first.*", wt(VG, 1, 3)]]} size={100} />
      <Bubble from="Kemi" text="Who's sending the money?" at={wt(VG, 1, 6)} left={70} top={1180} size={42} />
      <Bubble text="Not me" at={wt(VG, 1, 9) + 0.1} right={70} top={1330} me size={42} maxW={420} />
    </Shot>
  );
  const B2 = () => (
    <Shot n={37} dur={D(2)} fg={[1, 1.07]}>
      <Head rows={[["Fair.", 0.1], ["You *request first.*", wt(VG, 2, 5)]]} size={112} />
      <Chip at={wt(VG, 2, 5)} left={70} top={1240} gold size={42}>1 · Request</Chip>
      <Chip at={wt(VG, 2, 6) + 0.2} left={380} top={1240} size={42}>2 · Host says yes</Chip>
      <Chip at={wt(VG, 2, 6) + 0.6} left={790} top={1240} size={42}>3 · Pay</Chip>
      <UrlCallout at={wu(VG, 2)} />
    </Shot>
  );
  const B3 = () => (
    <Shot n={27} dur={D(3)} fg={[1, 1.05]}>
      <Head rows={[["Total shown *first.*", 0.1], ["₦0 until *yes.*", wt(VG, 3, 8)]]} size={108} />
      <Glass top={980} left={70} right={70} at={wt(VG, 3, 3)} light pad="12px 44px">
        {[["Total", "Shown before you ask", wt(VG, 3, 4)], ["Request sent", "₦0", wt(VG, 3, 8)], ["Host says yes", "Now you pay", wt(VG, 3, 13)]].map(([a, b, at], i) => (
          <Row key={i} a={a as string} b={b as string} at={at as number} last={i === 2} />
        ))}
      </Glass>
    </Shot>
  );
  const B4 = () => (
    <Shot n={28} dur={D(4)} fg={[1.16, 1.24]} origin="45% 33%" drift={[0, 0]}>
      <Head rows={[["What's left to *argue about?*", 0.1], ["The *big room.*", wt(VG, 4, 12)]]} size={92} />
      <Bubble from="Tobi" text="Big room is mine" at={wt(VG, 4, 6)} left={70} top={1180} size={42} />
      <Bubble from="Kemi" text="In your dreams" at={wt(VG, 4, 13)} right={70} top={1330} me size={42} maxW={520} />
    </Shot>
  );
  const B5 = () => (
    <Shot n={37} dur={D(5)} fg={[1, 1.05]}><EndOverlay head={["Bring your people.", "Skip the gamble."]} size={92} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "notify", vol: 0.4 }, { at: 0.9, name: "notify", vol: 0.4 }, { at: 1.3, name: "notify", vol: 0.4 },
    { at: L[1].start + wt(VG, 1, 6) - 0.1, name: "notify", vol: 0.4 }, { at: L[1].start + wt(VG, 1, 9), name: "notify", vol: 0.35 },
    { at: L[2].start - 0.05, name: "swoosh", vol: 0.35 }, { at: L[2].start + wt(VG, 2, 5), name: "tap", vol: 0.4 },
    { at: L[3].start + wt(VG, 3, 8) - 0.1, name: "ding", vol: 0.35 }, { at: L[3].start + wt(VG, 3, 13) - 0.1, name: "chime", vol: 0.35 },
    { at: L[4].start + wt(VG, 4, 6) - 0.1, name: "notify", vol: 0.4 }, { at: L[4].start + wt(VG, 4, 13) - 0.1, name: "notify", vol: 0.4 },
    { at: L[5].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VG}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VG} until={L[5].start - 0.12} />
      <Soundtrack vid={VG} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};

const Row: React.FC<{ a: string; b: string; at: number; last?: boolean }> = ({ a, b, at, last }) => {
  const t = useSec(); const p = seg(t, at, 0.4);
  return <div style={{ display: "flex", justifyContent: "space-between", fontSize: 42, padding: "24px 0", borderBottom: last ? "none" : "2px solid rgba(14,31,59,.12)", opacity: p, translate: `0 ${(1 - p) * 14}px` }}><span>{a}</span><b style={{ color: last ? C.ok : C.ink }}>{b}</b></div>;
};

/* ───────────────────────── 3 · Arrival ───────────────────────── */
const VA = "castArrival";
export const CastArrival: React.FC = () => {
  const L = lines(VA); const T = total(VA); const D = (i: number) => beatLen(VA, i, T);
  const B0 = () => (
    <Shot n={30} dur={D(0)} fg={[1, 1.08]}>
      <Head rows={[["Meeting at *nine.*", 0.1], ["Flight lands at *six.*", wt(VA, 0, 3)]]} size={104} />
      <Glass top={1120} left={70} w={440} at={wt(VA, 0, 2)}><div style={{ fontSize: 28, color: C.mist, fontWeight: 600 }}>Meeting</div><div style={{ fontFamily: SERIF, fontSize: 84, letterSpacing: "-0.02em" }}>9:00</div></Glass>
      <Glass top={1120} right={70} w={440} at={wt(VA, 0, 6)}><div style={{ fontSize: 28, color: C.mist, fontWeight: 600 }}>Flight lands</div><div style={{ fontFamily: SERIF, fontSize: 84, letterSpacing: "-0.02em" }}>6:00</div></Glass>
      <Chip at={wt(VA, 0, 8)} left={70} top={1340} gold size={46}>Where's the key?</Chip>
    </Shot>
  );
  const B1 = () => {
    const t = useSec(); const ring = 1 + 0.06 * Math.sin(t * 9);
    return (
      <Shot n={23} dur={D(1)} fg={[1, 1.06]}>
        <Head rows={[["You know the *call.*", 0.1]]} size={112} />
        <Tag text="Dramatisation" top={900} />
        <Glass top={970} left={70} w={520} at={0.3} pad="22px 30px">
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ width: 72, height: 72, borderRadius: 36, background: C.gold2, scale: String(ring) }} />
            <div><div style={{ fontSize: 26, color: C.mist, fontWeight: 600 }}>Calling</div><div style={{ fontSize: 40, fontWeight: 600 }}>Landlord</div></div>
          </div>
        </Glass>
        <Bubble text="I'm at the gate." at={wt(VA, 1, 4)} left={70} top={1130} size={44} maxW={520} />
        <Bubble text="Which gate?" at={wt(VA, 1, 9)} right={70} top={1290} me size={44} maxW={460} />
      </Shot>
    );
  };
  const B2 = () => (
    <Shot n={24} dur={D(2)} fg={[1, 1.07]}>
      <Head rows={[["The address *unlocks*", 0.1], ["once you're *confirmed.*", wt(VA, 2, 6)]]} size={100} />
      <AddressCard at={0.6} top={1010} unlockAt={wt(VA, 2, 10)} />
    </Shot>
  );
  const B3 = () => {
    const t = useSec();
    const steps = ["Main gate", "Second floor", "Door on your left"];
    return (
      <Shot n={24} dur={D(3)} fg={[1.2, 1.28]} origin="50% 28%" drift={[0, 0]}>
        <Head rows={[["Step by *step.*", 0.1], ["Right to the *door.*", wt(VA, 3, 7)]]} size={108} />
        <Glass top={900} left={70} w={760} at={wt(VA, 3, 2)}>
          <div style={{ fontSize: 30, fontWeight: 700, color: C.gold2, letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 22 }}>Arrival guide</div>
          {steps.map((s, i) => { const p = seg(t, wt(VA, 3, 4) + i * 0.55, 0.4); return <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, fontSize: 44, fontWeight: 500, marginBottom: 18, opacity: 0.2 + 0.8 * p }}><div style={{ width: 52, height: 52, borderRadius: 26, background: C.gold2, color: C.ink, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 }}>{i + 1}</div>{s}</div>; })}
          <div style={{ fontFamily: SANS, fontSize: 24, color: C.mist }}>Illustrative</div>
        </Glass>
        <UrlCallout at={wu(VA, 3)} />
      </Shot>
    );
  };
  const B4 = () => (
    <Shot n={31} dur={D(4)} fg={[1, 1.06]}>
      <Head rows={[["Request *first.*", 0.1], ["₦0 until *yes.*", wt(VA, 4, 8)]]} size={112} />
      <Receipt top={1010} a={wt(VA, 4, 5)} b={wt(VA, 4, 12)} />
    </Shot>
  );
  const B5 = () => (
    <Shot n={31} dur={D(5)} fg={[1.16, 1.22]} origin="50% 33%" drift={[0, 0]}>
      <Head rows={[["Same as the *photos.*", 0.1]]} size={108} />
      <Chip at={wt(VA, 5, 4)} left={70} top={1180} gold size={46}>✓ Photos match</Chip>
    </Shot>
  );
  const B6 = () => (
    <Shot n={30} dur={D(6)} fg={[1, 1.05]}><EndOverlay head={["Arrive like", "you live here."]} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "tap", vol: 0.35 }, { at: L[0].start + wt(VA, 0, 8) - 0.1, name: "ding", vol: 0.35 },
    { at: L[1].start + 0.2, name: "notify", vol: 0.45 }, { at: L[1].start + wt(VA, 1, 4) - 0.1, name: "notify", vol: 0.35 }, { at: L[1].start + wt(VA, 1, 9) - 0.1, name: "notify", vol: 0.35 },
    { at: L[2].start + wt(VA, 2, 10) - 0.1, name: "lock", vol: 0.5 }, { at: L[2].start + wt(VA, 2, 10) + 0.1, name: "chime", vol: 0.4 },
    ...[0, 1, 2].map((i) => ({ at: L[3].start + wt(VA, 3, 4) + i * 0.55 - 0.1, name: "tap", vol: 0.4 })),
    { at: L[4].start + wt(VA, 4, 8) - 0.1, name: "ding", vol: 0.35 }, { at: L[5].start + wt(VA, 5, 4) - 0.1, name: "chime", vol: 0.4 },
    { at: L[6].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VA}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VA} until={L[6].start - 0.12} />
      <Soundtrack vid={VA} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 4 · The one weekend ───────────────────────── */
const VW = "castWeekend";
export const CastWeekend: React.FC = () => {
  const L = lines(VW); const T = total(VW); const D = (i: number) => beatLen(VW, i, T);
  const B0 = () => (
    <Shot n={27} dur={D(0)} fg={[1, 1.06]}>
      <Head rows={[["One anniversary *weekend*", 0.1], ["a year.", wt(VW, 0, 7)]]} size={86} />
      <Chip at={wt(VW, 0, 3)} left={70} top={1200} gold size={44}>Fri – Sun</Chip>
    </Shot>
  );
  const B1 = () => {
    const t = useSec();
    return (
      <Shot n={31} dur={D(1)} fg={[1, 1.07]}>
        <Head rows={[["Don't spend it", 0.1], ["*refreshing.*", wt(VW, 1, 3)]]} size={112} />
        <Glass top={1060} left={70} w={560} at={wt(VW, 1, 3)} pad="26px 34px">
          <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 42, fontWeight: 500 }}>
            <svg width="54" height="54" viewBox="0 0 54 54" style={{ rotate: `${t * 360 * 1.5}deg` }}><circle cx="27" cy="27" r="21" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="6" /><path d="M27 6 A21 21 0 0 1 48 27" fill="none" stroke={C.gold2} strokeWidth="6" strokeLinecap="round" /></svg>
            Refreshing…
          </div>
        </Glass>
      </Shot>
    );
  };
  const B2 = () => (
    <Shot n={34} dur={D(2)} fg={[1, 1.07]}>
      <Head rows={[["Don't spend it arguing", 0.1], ["about the *photos.*", wt(VW, 2, 5)]]} size={86} />
      <Tag text="Dramatisation" top={900} />
      <Bubble from="Unknown number" text="That's not what the photos showed." at={wt(VW, 2, 4)} right={70} top={980} me size={40} maxW={600} />
    </Shot>
  );
  const B3 = () => (
    <Shot n={27} dur={D(3)} fg={[1.12, 1.19]} origin="50% 35%" drift={[0, 0]}>
      <Head rows={[["Look for", 0.1], ["the *badge.*", wt(VW, 3, 6)]]} size={100} />
      <Glass top={1010} left={70} w={900} at={wt(VW, 3, 3)}>
        <TickRow text="Verified by HAMLET" at={wt(VW, 3, 5)} />
        <TickRow text="Request it" at={wt(VW, 3, 7)} />
        <TickRow text="Pay when the host says yes" at={wt(VW, 3, 9)} />
      </Glass>
    </Shot>
  );
  const B4 = () => {
    const t = useSec(); const p = seg(t, wt(VW, 4, 1), 0.5, E.inOut);
    return (
      <Shot n={32} dur={D(4)} fg={[1, 1.05]}>
        <Head rows={[["Then *switch off.*", 0.1]]} size={120} />
        <Glass top={1090} left={70} w={640} at={0.2} pad="24px 34px">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 42, fontWeight: 500 }}>
            <span>Do not disturb</span>
            <div style={{ width: 120, height: 64, borderRadius: 32, background: p > 0.5 ? C.gold2 : "rgba(255,255,255,.25)", position: "relative" }}><div style={{ position: "absolute", top: 6, left: 6 + 56 * p, width: 52, height: 52, borderRadius: 26, background: "#fff" }} /></div>
          </div>
        </Glass>
      </Shot>
    );
  };
  const B5 = () => (
    <Shot n={29} dur={D(5)} fg={[1, 1.05]} dim={0.05}><EndOverlay head={["Lagos, verified.", "Your stay, sorted."]} size={96} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "impact", vol: 0.3 }, { at: L[0].start + wt(VW, 0, 3) - 0.1, name: "tap", vol: 0.35 },
    { at: L[1].start + wt(VW, 1, 3) - 0.1, name: "tap", vol: 0.35 },
    { at: L[2].start + wt(VW, 2, 4) - 0.1, name: "notify", vol: 0.4 },
    ...[5, 7, 9].map((k) => ({ at: L[3].start + wt(VW, 3, k) - 0.1, name: "tap", vol: 0.4 })),
    { at: L[5].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VW}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VW} until={L[5].start - 0.12} />
      <Soundtrack vid={VW} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 5 · Mummy is booking ───────────────────────── */
const VP = "castParent";
export const CastParent: React.FC = () => {
  const L = lines(VP); const T = total(VP); const D = (i: number) => beatLen(VP, i, T);
  const B0 = () => (
    <Shot n={43} dur={D(0)} fg={[1, 1.06]} bg={[1, 1.06]} drift={[0, 0]} origin="50% 40%">
      <Head rows={[["Your children are", 0.1], ["*flying home.*", wt(VP, 0, 3)]]} size={108} />
    </Shot>
  );
  const B1 = () => (
    <Shot n={43} dur={D(1)} fg={[1.04, 1.1]} bg={[1.04, 1.1]} drift={[0, 0]} origin="50% 28%">
      <Head rows={[["And you're the one *booking.*", 0.1]]} size={104} />
      <Tag text="Family group" top={1130} />
      <Bubble from="Tolu" text="Mummy, can you book a place for all of us?" at={0.35} left={70} top={1200} size={40} />
      <Bubble from="Amaka" text="Somewhere nice o!" at={1.1} right={70} top={1380} me size={40} maxW={460} />
    </Shot>
  );
  const B2 = () => (
    <Shot n={43} dur={D(2)} fg={[1.06, 1.12]} bg={[1.06, 1.12]} drift={[0, 0]} origin="50% 24%">
      <Head rows={[["You won't send money", 0.1], ["to a *stranger.*", wt(VP, 2, 5)]]} size={96} />
      <Tag text="Dramatisation" top={1130} />
      <Bubble from="Unknown number" text="Send the deposit today, Ma." at={wt(VP, 2, 6)} left={70} top={1200} size={42} />
      <Chip at={wt(VP, 2, 9)} left={70} top={1400} gold size={46}>Not for your children.</Chip>
    </Shot>
  );
  const B3 = () => (
    <Shot n={38} dur={D(3)} fg={[1, 1.07]}>
      <Head rows={[["Start at *hamlet.rest*", 0.1], ["Look for the *badge.*", wt(VP, 3, 7)]]} size={92} />
      <Glass top={1000} left={70} w={760} at={wt(VP, 3, 9)}>
        <div style={{ fontSize: 30, fontWeight: 700, color: C.gold2, letterSpacing: ".06em", textTransform: "uppercase", marginBottom: 22 }}>Verified by HAMLET</div>
        <TickRow text="Visited in person" at={wt(VP, 3, 11)} />
        <TickRow text="Photos checked on-site" at={wt(VP, 3, 13)} />
      </Glass>
      <UrlCallout at={wu(VP, 3) - 0.3} />
    </Shot>
  );
  const B4 = () => (
    <Shot n={27} dur={D(4)} fg={[1, 1.05]}>
      <Head rows={[["Request *first.*", 0.1], ["₦0 until *yes.*", wt(VP, 4, 2)]]} size={112} />
      <Receipt top={1010} a={wt(VP, 4, 2)} b={wt(VP, 4, 7)} />
    </Shot>
  );
  const B5 = () => (
    <Shot n={43} dur={D(5)} fg={[1.0, 1.06]} bg={[1.0, 1.06]} drift={[0, 0]}>
      <Head rows={[["The address *unlocks.*", 0.1], ["Send it to *everyone.*", wt(VP, 5, 5)]]} size={100} />
      <AddressCard at={0.5} top={1010} unlockAt={wt(VP, 5, 4)} />
      <Bubble text="Address sent to Family ✓" at={wt(VP, 5, 8)} right={70} top={1330} me size={40} maxW={620} />
    </Shot>
  );
  const B6 = () => (
    <Shot n={37} dur={D(6)} fg={[1, 1.05]}><EndOverlay head={["Let them land.", "Your stay, sorted."]} size={100} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "tap", vol: 0.3 }, { at: L[1].start + 0.4, name: "notify", vol: 0.4 }, { at: L[1].start + 1.2, name: "notify", vol: 0.4 },
    { at: L[2].start + wt(VP, 2, 6) - 0.1, name: "notify", vol: 0.4 },
    { at: L[3].start + wu(VP, 3) - 0.35, name: "chime", vol: 0.45 }, { at: L[3].start + wt(VP, 3, 9) - 0.1, name: "stamp", vol: 0.35 },
    { at: L[4].start + wt(VP, 4, 2) - 0.1, name: "ding", vol: 0.35 }, { at: L[4].start + wt(VP, 4, 7) - 0.1, name: "chime", vol: 0.35 },
    { at: L[5].start + wt(VP, 5, 4) - 0.1, name: "lock", vol: 0.5 }, { at: L[5].start + wt(VP, 5, 4) + 0.1, name: "chime", vol: 0.4 }, { at: L[5].start + wt(VP, 5, 8) - 0.1, name: "notify", vol: 0.4 },
    { at: L[6].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VP}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VP} until={L[6].start - 0.12} />
      <Soundtrack vid={VP} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};

/* ───────────────────────── 6 · No surprises at checkout ───────────────────────── */
const VX = "castPrice";
export const CastPrice: React.FC = () => {
  const L = lines(VX); const T = total(VX); const D = (i: number) => beatLen(VX, i, T);
  const B0 = () => (
    <Shot n={25} dur={D(0)} fg={[1, 1.07]} origin="50% 40%">
      <Head rows={[["That price looked *fine.*", 0.1], ["Until *checkout.*", wt(VX, 0, 4)]]} size={92} />
      <Chip at={wt(VX, 0, 5)} left={70} top={1240} gold size={46}>Checkout</Chip>
    </Shot>
  );
  const B1 = () => {
    const t = useSec();
    const rows: [string, number][] = [["Cleaning fee", wt(VX, 1, 0)], ["Service fee", wt(VX, 1, 2)], ["A deposit nobody explained", wt(VX, 1, 5)]];
    return (
      <Shot n={25} dur={D(1)} fg={[1.12, 1.19]} origin="50% 33%" drift={[0, 0]}>
        <Head rows={[["Then the *extras.*", 0.1]]} size={112} />
        <Tag text="Dramatisation" top={900} />
        <Glass top={970} left={70} right={70} at={0.2} pad="18px 40px">
          {rows.map(([a, at], i) => { const p = seg(t, at, 0.4, E.back); return (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 42, padding: "20px 0", borderBottom: i < 2 ? "2px solid rgba(255,255,255,.15)" : "none", opacity: p > 0 ? 1 : 0, translate: `${(1 - p) * 60}px 0` }}>
              <span>{a}</span><b style={{ color: "#ff9b8a" }}>+ ₦ ?</b>
            </div>); })}
        </Glass>
      </Shot>
    );
  };
  const B2 = () => {
    const t = useSec(); const s = seg(t, wt(VX, 2, 5), 0.4, E.inOut);
    return (
      <Shot n={23} dur={D(2)} fg={[1, 1.06]}>
        <Head rows={[["Suddenly your budget", 0.1], ["is a *different number.*", wt(VX, 2, 4)]]} size={94} />
        <Glass top={1130} left={70} w={620} at={wt(VX, 2, 2)} pad="26px 36px">
          <div style={{ fontSize: 28, color: C.mist, fontWeight: 600 }}>Your budget</div>
          <div style={{ position: "relative", fontFamily: SERIF, fontSize: 80, letterSpacing: "-0.02em" }}>₦ ••••••<div style={{ position: "absolute", left: 0, top: "52%", height: 7, width: `${s * 100}%`, background: "#ff9b8a", borderRadius: 4 }} /></div>
        </Glass>
      </Shot>
    );
  };
  const B3 = () => (
    <Shot n={22} dur={D(3)} fg={[1, 1.07]}>
      <Head rows={[["The total, *shown first.*", 0.1]]} size={104} />
      <Glass top={1020} left={70} w={900} at={wt(VX, 3, 3)}>
        <TickRow text="Total shown before you request" at={wt(VX, 3, 3) + 0.15} />
      </Glass>
      <UrlCallout at={wu(VX, 3)} />
    </Shot>
  );
  const B4 = () => (
    <Shot n={39} dur={D(4)} fg={[1, 1.08]} origin="50% 38%">
      <Head rows={[["Cleaning: *its own line.*", 0.1], ["Deposit: *refundable.*", wt(VX, 4, 5)]]} size={90} />
      <Glass top={1000} left={70} w={900} at={0.3}>
        <TickRow text="Cleaning is its own line" at={wt(VX, 4, 0) + 0.1} />
        <TickRow text="Caution deposit is refundable" at={wt(VX, 4, 6) + 0.1} />
        <TickRow text="Everything itemised" at={wt(VX, 4, 11) + 0.1} />
      </Glass>
    </Shot>
  );
  const B5 = () => (
    <Shot n={31} dur={D(5)} fg={[1, 1.06]}>
      <Head rows={[["₦0 until *yes.*", 0.1]]} size={120} />
      <Receipt top={1010} a={wt(VX, 5, 1)} b={wt(VX, 5, 6)} />
    </Shot>
  );
  const B6 = () => (
    <Shot n={37} dur={D(6)} fg={[1, 1.05]}><EndOverlay head={["Know the number", "before you ask."]} size={100} /></Shot>
  );
  const sfx: Sfx[] = [
    { at: 0.5, name: "tap", vol: 0.3 }, { at: L[0].start + wt(VX, 0, 4) - 0.1, name: "buzz", vol: 0.3 },
    { at: L[1].start + wt(VX, 1, 0), name: "notify", vol: 0.4 }, { at: L[1].start + wt(VX, 1, 2), name: "notify", vol: 0.4 }, { at: L[1].start + wt(VX, 1, 5), name: "notify", vol: 0.4 },
    { at: L[2].start + wt(VX, 2, 5), name: "swoosh", vol: 0.3 },
    { at: L[3].start + wu(VX, 3) - 0.35, name: "chime", vol: 0.45 }, { at: L[3].start + wt(VX, 3, 3) + 0.1, name: "stamp", vol: 0.35 },
    ...[0, 6, 11].map((k) => ({ at: L[4].start + wt(VX, 4, k), name: "tap", vol: 0.4 })),
    { at: L[5].start + wt(VX, 5, 1) - 0.1, name: "ding", vol: 0.35 }, { at: L[5].start + wt(VX, 5, 6) - 0.1, name: "chime", vol: 0.35 },
    { at: L[6].start + 0.8, name: "swoosh", vol: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Beats vid={VX}>{[<B0 />, <B1 />, <B2 />, <B3 />, <B4 />, <B5 />, <B6 />]}</Beats>
      <UrlBug />
      <CaptionUntil vid={VX} until={L[6].start - 0.12} />
      <Soundtrack vid={VX} sfx={sfx} musicGain={0.5} />
    </AbsoluteFill>
  );
};
