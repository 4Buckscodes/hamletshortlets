import React from "react";
import { AbsoluteFill } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Stage as Studio } from "../pro/studio";
import { Coin, Floor, House, Mark, Pin, Shield, Tower, Trail, cityPlan, onArc } from "../pro/kit";
import { Cam, Glyphs3D } from "../three/kit3d";
import { C, GOLD, Reveal, SANS, SERIF, ease } from "./kit";
import { E, seg } from "../anim";

const VID = "filmBrand";
const CITY = cityPlan(41, 6.4);
const HERO = CITY.reduce((b, c, i) => (Math.hypot(c.x, c.z) < 1.3 && c.h > CITY[b].h ? i : b), 0);
const H = CITY[HERO];
const TopShade = () => <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 760, background: "linear-gradient(180deg, rgba(4,7,13,0.92) 0%, rgba(4,7,13,0.7) 55%, rgba(4,7,13,0) 100%)" }} />;
const BottomShade = () => <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 900, background: "linear-gradient(0deg, rgba(4,7,13,0.95) 0%, rgba(4,7,13,0.75) 55%, rgba(4,7,13,0) 100%)" }} />;
const twinkle = (i: number, t: number) => 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * (0.7 + (i % 5) * 0.23) + i * 1.7));

const City: React.FC<{ t: number; dim?: number; goldHero?: number; spread?: number }> = ({ t, dim = 0, goldHero = 0, spread = 0 }) => (
  <>
    {CITY.map((b, i) => {
      const r = Math.hypot(b.x, b.z);
      const g = i === HERO ? goldHero : spread > 0 ? Math.min(1, Math.max(0, spread * 9 - r) / 1.5) : 0;
      return <Tower key={i} x={b.x} z={b.z} h={b.h} lit={twinkle(i, t) * (1 - dim)} gold={g} />;
    })}
    <Floor color="#060c18" />
  </>
);

const Night: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Studio bg="#04070d" fog={[16, 46]} exposure={1.0}>{children}</Studio>
);

/* 0 · aerial */
const S0 = () => {
  const t = useSec();
  return (
    <AbsoluteFill>
      <Night><Cam pos={[-14 + t * 1.6, 15 - t * 0.6, 16 - t * 0.8]} look={[0, 1.5, 0]} fov={40} /><City t={t} /></Night>
      <TopShade />
      <Reveal text="Lagos never sleeps." at={0.2} top={300} size={110} />
    </AbsoluteFill>
  );
};
/* 1 · street-level glide */
const S1 = () => {
  const t = useSec();
  return (
    <AbsoluteFill>
      <Night><Cam pos={[-7 + t * 2.2, 1.6, 7.5]} look={[-4 + t * 2.2, 2.6, 0]} fov={46} /><City t={t * 2} /></Night>
      <TopShade />
      <Reveal text="Countless doors." at={0.1} top={300} size={100} />
      <Reveal text="Countless listings." at={1.1} top={420} size={100} />
    </AbsoluteFill>
  );
};
/* 2 · doubt */
const S2 = () => {
  const t = useSec();
  const d = seg(t, 0, 1.2, E.inOut);
  const ang = 0.6 + t * 0.05;
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[Math.sin(ang) * 17, 10, Math.cos(ang) * 17]} look={[0, 2, 0]} fov={40} />
        <City t={t} dim={0.8 * d} />
        {CITY.filter((_, i) => i % 3 === 0).map((b, k) => (
          <Glyphs3D key={k} text="?" size={0.9} depth={0.2} color="#e9e4d8" position={[b.x, b.h + 1 + Math.sin(t * 2 + k) * 0.15, b.z]} rotation={[0, ang, 0]} scale={seg(t, 0.4 + (k % 7) * 0.1, 0.4, E.back)} />
        ))}
      </Night>
      <TopShade />
      <Reveal text="But which ones" at={0.3} top={300} size={104} />
      <Reveal text="are *real?" at={0.9} top={430} size={104} />
    </AbsoluteFill>
  );
};
/* 3 · the ones we have checked: hero lights gold, pin lands */
const S3 = () => {
  const t = useSec();
  const ang = 0.9 + t * 0.06;
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[H.x + Math.sin(ang) * 11, 7, H.z + Math.cos(ang) * 11]} look={[H.x, 2.6, H.z]} fov={40} />
        <City t={t} dim={0.75} goldHero={seg(t, 0.6, 1.6, E.inOut)} />
        <Pin position={[H.x, H.h + 0.05 + (1 - seg(t, 0.2, 0.9, E.out)) * 6, H.z]} scale={0.9} />
      </Night>
      <TopShade />
      <Reveal text="The ones we’ve checked" at={0.2} top={300} size={92} />
      <Reveal text="carry our *badge." at={0.9} top={410} size={92} />
    </AbsoluteFill>
  );
};
/* 4 · the checks: shield */
const S4 = () => {
  const t = useSec();
  const ang = 1.3 + t * 0.06;
  const checks = ["Who owns it", "Who can let it", "The photos are true"];
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[H.x + Math.sin(ang) * 14, 7.5, H.z + Math.cos(ang) * 14]} look={[H.x, 5.2, H.z]} fov={40} />
        <City t={t} dim={0.75} goldHero={1} />
        <Shield position={[H.x, H.h + 2.2 + Math.sin(t * 2) * 0.08, H.z]} rotation={[0, ang + Math.sin(t) * 0.3, 0]} scale={1.15 * seg(t, 0.1, 0.7, E.back)} />
      </Night>
      <BottomShade />
      <div style={{ position: "absolute", left: 90, right: 90, top: 1300 }}>
        {checks.map((c, i) => (
          <div key={c} style={{ display: "flex", alignItems: "center", gap: 20, padding: "14px 0", opacity: ease(t, 0.9 + i * 0.9, 0.4), filter: `blur(${(1 - ease(t, 0.9 + i * 0.9, 0.4)) * 8}px)` }}>
            <div style={{ width: 54, height: 54, borderRadius: 27, background: GOLD, display: "flex", alignItems: "center", justifyContent: "center" }}><svg width={32} height={32} viewBox="0 0 40 40"><path d="M8 21 L17 30 L33 11" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
            <span style={{ fontFamily: SERIF, fontSize: 62, color: C.paper, letterSpacing: "-0.02em" }}>{c}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
/* 5 · request first, pay on yes */
const GUESTS: [number, number, number][] = [[-7, 0.6, 3], [6.5, 0.6, 4], [-5, 0.6, -6], [7, 0.6, -4]];
const S5 = () => {
  const t = useSec();
  const ang = 0.4 + t * 0.05;
  const yes = t > 1.9;
  const top: [number, number, number] = [H.x, H.h + 0.3, H.z];
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[Math.sin(ang) * 18, 11, Math.cos(ang) * 18]} look={[0, 2, 0]} fov={40} />
        <City t={t} dim={0.7} goldHero={1} />
        {GUESTS.map((g, i) => <House key={i} x={g[0]} z={g[2]} s={0.9} lit={1} />)}
        {GUESTS.map((g, i) => <Trail key={`t${i}`} a={[g[0], 1.2, g[2]]} b={top} lift={3} p={seg(t, 0.3 + i * 0.25, 0.8, E.out)} />)}
        {yes && GUESTS.map((g, i) => {
          const ph = ((t - 1.9) * 0.6 + i * 0.25) % 1;
          return <Coin key={`c${i}`} r={0.35} position={onArc([g[0], 1.2, g[2]], top, 3, ph)} rotation={[0.2, t * 3 + i, 0]} />;
        })}
      </Night>
      <TopShade />
      <Reveal text="Guests request first," at={0.2} top={300} size={88} />
      <Reveal text="and pay when the host says *yes." at={1.6} top={420} size={80} />
    </AbsoluteFill>
  );
};
/* 6 · owners whole, agents credited */
const AGENTS: [number, number, number][] = [[-4.5, 0, 4.5], [4.5, 0, 4.5], [0, 0, -6]];
const S6 = () => {
  const t = useSec();
  const ang = 2.1 + t * 0.05;
  const top: [number, number, number] = [H.x, H.h + 0.3, H.z];
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[H.x + Math.sin(ang) * 14, 9, H.z + Math.cos(ang) * 14]} look={[H.x, 2.6, H.z]} fov={40} />
        <City t={t} dim={0.7} goldHero={1} />
        {AGENTS.map((a, i) => <Pin key={i} position={[a[0], 0.02, a[2]]} scale={0.8 * seg(t, 1.8 + i * 0.2, 0.5, E.back)} />)}
        {AGENTS.map((a, i) => {
          const p = seg(t, 2.3 + i * 0.3, 1.0, E.inOut);
          return p > 0 && p < 1 ? <Coin key={`c${i}`} r={0.35} position={onArc(top, [a[0], 1.5, a[2]], 2.5, p)} rotation={[0.2, t * 3 + i, 0]} /> : null;
        })}
      </Night>
      <TopShade />
      <Reveal text="Owners keep their rate *whole." at={0.2} top={240} size={78} />
      <Reveal text="Agents are *credited." at={2.0} top={440} size={78} />
    </AbsoluteFill>
  );
};
/* 7 · one standard: gold spreads across the city */
const S7 = () => {
  const t = useSec();
  const ang = 0.2 + t * 0.07;
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[Math.sin(ang) * (19 + t), 13 + t * 0.6, Math.cos(ang) * (19 + t)]} look={[0, 1.5, 0]} fov={40} />
        <City t={t} dim={0.5} goldHero={1} spread={seg(t, 0.3, 3.2, E.inOut)} />
      </Night>
      <TopShade />
      <Reveal text="One standard," at={0.2} top={300} size={100} />
      <Reveal text="for every door in *Lagos." at={1.0} top={420} size={92} />
    </AbsoluteFill>
  );
};
/* 8 · logo */
const S8 = () => {
  const t = useSec();
  const p = seg(t, 0, 1.4, E.out);
  return (
    <AbsoluteFill>
      <Night>
        <Cam pos={[0, 0, 9]} look={[0, 0.8, 0]} fov={34} />
        <Mark position={[0, 1.7, 0]} rotation={[0.08, (1 - p) * Math.PI * 1.5 + Math.sin(t * 0.8) * 0.15, 0]} scale={1.45 * (0.7 + 0.3 * p)} stem="gold" depth={8} />
        <pointLight position={[0, 3, 4]} intensity={25} distance={12} color="#ffe2b0" />
      </Night>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1180, textAlign: "center", fontFamily: SERIF, fontSize: 120, letterSpacing: ".04em", color: C.paper, opacity: ease(t, 0.8, 0.8), filter: `blur(${(1 - ease(t, 0.8, 0.8)) * 12}px)` }}>HAMLET.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1340, textAlign: "center", fontFamily: SERIF, fontSize: 64, color: GOLD, opacity: ease(t, 1.4, 0.8) }}>Your stay, sorted.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1520, textAlign: "center", fontFamily: SANS, fontWeight: 700, fontSize: 40, color: C.paper, opacity: ease(t, 2.0, 0.6) }}>hamlet.rest</div>
    </AbsoluteFill>
  );
};

export const BrandFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [
    { at: 0.05, name: "riser", vol: 0.2 }, { at: at(1), name: "swoosh", vol: 0.3 },
    { at: at(3, 0.9), name: "land", vol: 0.4 }, { at: at(3, 0.9), name: "glass", vol: 0.3 },
    { at: at(4, 0.2), name: "chime", vol: 0.25 },
    { at: at(5, 1.9), name: "chime", vol: 0.3 }, ...[0, 1, 2].map((i) => ({ at: at(6, 3.2 + i * 0.3), name: "clink", vol: 0.3 })),
    { at: at(7, 0.3), name: "riser", vol: 0.3 }, { at: at(8), name: "glass", vol: 0.4 },
  ];
  return (
    <AbsoluteFill style={{ background: "#04070d" }}>
      <Beats vid={VID}>{[<S0 />, <S1 />, <S2 />, <S3 />, <S4 />, <S5 />, <S6 />, <S7 />, <S8 />]}</Beats>
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.6} />
    </AbsoluteFill>
  );
};
