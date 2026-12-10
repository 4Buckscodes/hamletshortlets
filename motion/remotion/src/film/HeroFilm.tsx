import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { Beats, Sfx, Soundtrack, lines, useSec } from "../kit/kit";
import { Captions } from "../kit/captions";
import { Stage as Studio, Gold, P } from "../pro/studio";
import { Coin, Mark, Pin, Shield, Trail, cityPlan, onArc } from "../pro/kit";
import { Cam } from "../three/kit3d";
import { C, GOLD, Reveal, SANS, SERIF, ease } from "./kit";
import { E, clamp, seg } from "../anim";

/*
 * Film 08 · "The standard": one persistent 3D Lagos waterfront, filmed from
 * many angles, dusk → night → dawn. Every element is illustrative.
 */
const VID = "filmHero";
type V3 = [number, number, number];

/* ---------------- world layout ---------------- */
const WL = -0.25; // water level
const CZ = -7; // city centre (z)
const SHORE = 0.5; // shoreline (z)
const rnd = (seed: number) => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
type B = { x: number; z: number; h: number; w: number; v: number; ox: number; oy: number };
const CITY: B[] = (() => {
  const r = rnd(41);
  return cityPlan(77, 6.4).map((b) => ({ ...b, z: b.z + CZ, w: 0.74 + r() * 0.26, v: Math.floor(r() * 4), ox: Math.floor(r() * 4) / 4, oy: Math.floor(r() * 8) / 8 }));
})();
const SKYLINE: B[] = (() => {
  const r = rnd(9), out: B[] = [];
  for (let i = 0; i < 34; i++) {
    const x = -30 + i * 1.8 + r() * 0.8;
    if (Math.abs(x) < 7.5 && r() < 0.7) continue;
    out.push({ x, z: -17 - r() * 14, h: 1.2 + r() * 3.4, w: 1 + r() * 0.8, v: Math.floor(r() * 4), ox: 0, oy: Math.floor(r() * 8) / 8 });
  }
  return out;
})();
const HERO_I = CITY.reduce((b, c, i) => (Math.hypot(c.x, c.z - CZ) < 1.4 && c.h > CITY[b].h ? i : b), 0);
const H = CITY[HERO_I];
const HUB_I = CITY.reduce((b, c, i) => (Math.hypot(c.x + 3.5, c.z - (CZ + 1.5)) < Math.hypot(CITY[b].x + 3.5, CITY[b].z - (CZ + 1.5)) ? i : b), 0);
const HUB = CITY[HUB_I];
const MANAGED = [...CITY.keys()].filter((i) => i !== HUB_I && Math.hypot(CITY[i].x - HUB.x, CITY[i].z - HUB.z) < 3.2).slice(0, 4);
const PINS: V3[] = [[-3.8, 0.06, SHORE - 0.9], [1.6, 0.06, SHORE - 0.7], [5.2, 0.06, SHORE - 0.9]];
const BX = 9, DECK = 0.55, PZ = 12, PH = 8; // bridge along z at x = BX, pylon at z = PZ
const twinkle = (i: number, t: number) => 0.75 + 0.25 * Math.sin(t * (0.5 + (i % 5) * 0.17) + i * 1.9);

/* Window textures (a few variants, shared): black with warm and cool lit windows */
const TEX: THREE.CanvasTexture[] = [];
const winTex = (v: number) => {
  if (TEX[v]) return TEX[v];
  const c = document.createElement("canvas"); c.width = 256; c.height = 512;
  const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 256, 512);
  const r = rnd(101 + v * 17); const cw = 64, rh = 64;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
    if (r() < 0.45) continue;
    const warm = r() < 0.82, b = 0.35 + r() * 0.65;
    g.fillStyle = warm ? `rgba(255,${(185 + r() * 45) | 0},${(105 + r() * 55) | 0},${b})` : `rgba(196,214,255,${b * 0.75})`;
    g.fillRect(i * cw + 10, j * rh + 14, cw - 20, rh - 26);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (TEX[v] = t);
};
const GLASS = new THREE.Color("#0c1424"), ROOF = new THREE.Color("#0a101c"), GOLDC = new THREE.Color(P.gold);

/* A glass tower with lit windows; gold = 0..1 turns it to the verified gold */
const NightTower: React.FC<{ b: B; lit: number; gold?: number; t: number; beacon?: boolean; window?: number }> = ({ b, lit, gold = 0, t, beacon, window = 0 }) => {
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(b.w, b.h, b.w);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4);
      if (face === 2 || face === 3) continue;
      uv.setXY(i, uv.getX(i) * (b.w / 0.9) + b.ox, uv.getY(i) * (b.h / 2.4) + b.oy);
    }
    g.translate(0, b.h / 2, 0);
    return g;
  }, [b]);
  const mats = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({ color: GLASS.clone(), metalness: 0.75, roughness: 0.26, emissiveMap: winTex(b.v), emissive: new THREE.Color("#ffffff"), envMapIntensity: 0.9 });
    const top = new THREE.MeshStandardMaterial({ color: ROOF.clone(), metalness: 0.5, roughness: 0.5 });
    return [side, side, top, top, side, side];
  }, [b]);
  const g = clamp(gold);
  mats[0].color.copy(GLASS).lerp(GOLDC, g);
  mats[0].metalness = 0.75 + g * 0.18;
  mats[0].roughness = 0.26 + g * 0.04;
  mats[0].envMapIntensity = 0.9 + g * 0.9;
  mats[0].emissiveIntensity = lit * (1.9 - g * 0.9);
  mats[2].color.copy(ROOF).lerp(GOLDC, g);
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh geometry={geo} material={mats} castShadow receiveShadow />
      <mesh position={[0, b.h + 0.03, 0]}><boxGeometry args={[b.w * 1.03, 0.05, b.w * 1.03]} /><meshStandardMaterial color={g > 0 ? "#ffd48a" : "#1b2333"} emissive="#ffc766" emissiveIntensity={0.02 + g * 1.5} toneMapped={g < 0.5} metalness={0.7} roughness={0.35} /></mesh>
      {beacon && <mesh position={[0, b.h + 0.45, 0]}><cylinderGeometry args={[0.02, 0.02, 0.8, 6]} /><meshStandardMaterial color="#9aa3b5" metalness={0.8} roughness={0.3} /></mesh>}
      {beacon && <mesh position={[0, b.h + 0.88, 0]}><sphereGeometry args={[0.06, 10, 10]} /><meshStandardMaterial color="#ff5a4a" emissive="#ff3b2b" emissiveIntensity={Math.sin(t * 2.4 + b.x) > 0.2 ? 4 : 0.3} toneMapped={false} /></mesh>}
      {window > 0 && <mesh position={[0.12, b.h - 0.75, b.w / 2 + 0.005]}><planeGeometry args={[0.2, 0.22]} /><meshStandardMaterial color="#ffd9a0" emissive="#ffcf8a" emissiveIntensity={4 * window} toneMapped={false} /></mesh>}
    </group>
  );
};

/* Sky behind the canvas: tod 0 dusk → 1 night → 2 dawn */
const SKY = [
  ["#0b1022", "#2a1d3a", "#c2673d", "#241a2a"],
  ["#03050b", "#081024", "#1a2442", "#080c18"],
  ["#14203d", "#4a3a5a", "#eeb06e", "#3a2c38"],
];
const mix = (a: string, b: string, k: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const skyAt = (tod: number) => {
  const i = Math.min(1, Math.floor(tod)), k = tod - i;
  return SKY[i].map((c, j) => mix(c, SKY[Math.min(2, i + 1)][j], k));
};
const Sky: React.FC<{ tod: number; hz?: number }> = ({ tod, hz = 50 }) => {
  const [top, mid, hor] = skyAt(tod);
  return <AbsoluteFill style={{ background: `linear-gradient(180deg, ${top} 0%, ${mid} ${hz - 18}%, ${hor} ${hz}%, ${mid} ${hz + 10}%, #04060c ${hz + 30}%)` }} />;
};
const TopShade = () => <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(4,6,12,.78) 0%, rgba(4,6,12,.45) 22%, rgba(4,6,12,0) 38%)" }} />;

const Grain = () => {
  const f = useCurrentFrame();
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.07, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <filter id={`hg${f % 4}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={f % 24} /></filter>
      <rect width="1080" height="1920" filter={`url(#hg${f % 4})`} />
    </svg>
  );
};
const Vignette = () => <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 52%, rgba(0,0,0,.55) 100%)", pointerEvents: "none" }} />;

/* Beam between two points (cables) */
const Beam: React.FC<{ a: V3; b: V3; r?: number }> = ({ a, b, r = 0.018 }) => {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A);
    return { pos: A.clone().add(Bv).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length() };
  }, [a.join(","), b.join(",")]);
  return <mesh position={pos} quaternion={quat}><cylinderGeometry args={[r, r, len, 6]} /><meshStandardMaterial color="#d9d2c2" metalness={0.6} roughness={0.35} /></mesh>;
};

/* Cable-stayed link bridge running out across the lagoon from the shore */
const Bridge: React.FC<{ t: number }> = ({ t }) => (
  <group>
    <mesh position={[BX, DECK, SHORE + 40]} castShadow><boxGeometry args={[1.4, 0.22, 80]} /><meshStandardMaterial color="#141b2b" roughness={0.5} metalness={0.4} /></mesh>
    {[-0.66, 0.66].map((dx) => <mesh key={dx} position={[BX + dx, DECK + 0.14, SHORE + 40]}><boxGeometry args={[0.05, 0.05, 80]} /><meshStandardMaterial color="#ffd48a" emissive="#ffc766" emissiveIntensity={1.6} toneMapped={false} /></mesh>)}
    {[...Array(26)].map((_, i) => <mesh key={i} position={[BX + (i % 2 ? 0.66 : -0.66), DECK + 0.32, SHORE + 1 + i * 3]}><sphereGeometry args={[0.07, 8, 8]} /><meshStandardMaterial color="#fff2d0" emissive="#ffd48a" emissiveIntensity={3} toneMapped={false} /></mesh>)}
    {[...Array(9)].map((_, i) => <mesh key={`p${i}`} position={[BX, (DECK + WL) / 2, SHORE + 6 + i * 8]}><boxGeometry args={[0.5, DECK - WL, 0.5]} /><meshStandardMaterial color="#111827" roughness={0.6} /></mesh>)}
    <mesh position={[BX, DECK + PH / 2, PZ]} castShadow><boxGeometry args={[0.45, PH, 0.6]} /><meshStandardMaterial color="#d8d2c4" roughness={0.45} metalness={0.3} /></mesh>
    <mesh position={[BX, DECK + PH + 0.12, PZ]}><sphereGeometry args={[0.12, 12, 12]} /><meshStandardMaterial color="#ff5a4a" emissive="#ff3b2b" emissiveIntensity={Math.sin(t * 3) > 0 ? 4 : 0.4} toneMapped={false} /></mesh>
    {[...Array(9)].flatMap((_, k) => [-1, 1].map((s) => <Beam key={`${k}${s}`} a={[BX, DECK + PH - 0.3 - k * 0.32, PZ]} b={[BX, DECK + 0.12, PZ + s * (1.2 + k * 1.2)]} />))}
  </group>
);

/* Land (embankment + hinterland) and the promenade along the shore */
const Land: React.FC<{ on: number }> = ({ on }) => (
  <group>
    <mesh position={[0, (0.05 + WL - 0.3) / 2, SHORE - 30]} receiveShadow><boxGeometry args={[140, 0.05 - WL + 0.3, 60]} /><meshStandardMaterial color="#0a0f1a" roughness={0.9} /></mesh>
    <mesh position={[0, 0.08, SHORE - 0.08]}><boxGeometry args={[70, 0.04, 0.06]} /><meshStandardMaterial color="#ffd48a" emissive="#ffc766" emissiveIntensity={2 * on} toneMapped={false} /></mesh>
    {[...Array(30)].map((_, i) => <mesh key={i} position={[-29 + i * 2, 0.42, SHORE - 0.25]}><sphereGeometry args={[0.06, 8, 8]} /><meshStandardMaterial color="#fff2d0" emissive="#ffd48a" emissiveIntensity={3 * on} toneMapped={false} /></mesh>)}
  </group>
);

type CityProps = { t: number; on?: number; dim?: number; heroGold?: number; spread?: number; heroWindow?: number; managed?: number[] };
const City: React.FC<CityProps> = ({ t, on = 1, dim = 0, heroGold = 0, spread = 0, heroWindow = 0, managed }) => (
  <group>
    <Land on={on} />
    {CITY.map((b, i) => {
      const r = Math.hypot(b.x, b.z - CZ);
      const sw = clamp(on * 1.6 - ((i * 37) % 29) / 29 * 0.6);
      const m = managed ? (i === HUB_I ? 1 : managed[MANAGED.indexOf(i)] ?? 0) : 0;
      const g = i === HERO_I ? heroGold : spread > 0 ? clamp((spread * 9 - r) / 1.5) : m;
      return <NightTower key={i} b={b} t={t} lit={twinkle(i, t) * sw * (i === HERO_I || m > 0 ? 1 : 1 - dim)} gold={g} beacon={b.h > 4.3 && i !== HERO_I} window={i === HERO_I ? heroWindow : 0} />;
    })}
    {SKYLINE.map((b, i) => <NightTower key={`s${i}`} b={b} t={t} lit={0.55 * clamp(on * 1.6 - (i % 7) / 7 * 0.6) * (1 - dim * 0.6)} beacon={b.h > 4.2} />)}
  </group>
);

/* The lagoon: a mirrored copy of the world under a dark, glossy water plane */
const Lagoon: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 0.74 }) => (
  <>
    {children}
    <group position={[0, 2 * WL, 0]} scale={[1, -1, 1]}>{children}</group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WL, 40]}>
      <planeGeometry args={[240, 80]} />
      <meshBasicMaterial color="#03060d" transparent opacity={opacity} />
    </mesh>
  </>
);

const World: React.FC<{ tod: number; children: React.ReactNode }> = ({ tod, children }) => (
  <Studio sky={skyAt(tod)[3]} fog={[26, 95]} exposure={0.9} warm>{children}</Studio>
);

const PulsePin: React.FC<{ p: V3; t: number; s?: number }> = ({ p, t, s = 1 }) => (
  <group position={p}>
    <Pin scale={0.5 * s} />
    {[0, 0.5].map((o) => {
      const k = (t * 0.7 + o) % 1;
      return <mesh key={o} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}><torusGeometry args={[(0.3 + k * 1.2) * s, 0.022 * s, 8, 56]} /><meshStandardMaterial color="#ffd48a" emissive="#ffc766" emissiveIntensity={2.2 * (1 - k)} transparent opacity={1 - k} toneMapped={false} /></mesh>;
    })}
  </group>
);

/* ---------------- scenes ---------------- */
const Frame: React.FC<{ tod: number; hz?: number; children: React.ReactNode; overlay?: React.ReactNode }> = ({ tod, hz, children, overlay }) => (
  <AbsoluteFill>
    <Sky tod={tod} hz={hz} />
    <World tod={tod}>{children}</World>
    <Vignette />
    {overlay}
    <Grain />
  </AbsoluteFill>
);

/* 0 · dusk; looking up the link bridge as the city switches on */
const S0 = () => {
  const t = useSec();
  return (
    <Frame tod={0.15 + t * 0.06} hz={50} overlay={<AbsoluteFill style={{ background: "#000", opacity: 1 - seg(t, 0, 1.2, E.inOut) }} />}>
      <Cam pos={[6.2 - t * 0.15, 1.6 + t * 0.1, 38 - t * 0.8]} look={[4.2 - t * 0.1, 2.6, -7]} fov={44} />
      <Lagoon><City t={t} on={seg(t, 1.4, 3.2, E.inOut)} /><Bridge t={t} /></Lagoon>
    </Frame>
  );
};

/* 1 · a guest landing, an owner waiting, an agent on the phone (cuts land on the spoken words) */
const S1 = () => {
  const t = useSec();
  const L = lines(VID)[1];
  const w = (word: string) => (L.words?.find((x) => x.w.toLowerCase().startsWith(word))?.s ?? 0) + 0.12;
  const ownerAt = w("owner") - 0.25, agentAt = w("agent") - 0.25;
  const shot = t < ownerAt ? 0 : t < agentAt ? 1 : 2;
  const A: V3 = [-10, 15, -40], Bp: V3 = [12, 6, -16];
  const pl = clamp(t / (ownerAt + 0.6));
  const plane = onArc(A, Bp, -1.5, pl);
  return (
    <Frame tod={0.45} hz={shot === 0 ? 70 : 50}>
      {shot === 0 && <Cam pos={[6.5, 1.2, 24]} look={[1, 8.5, -20]} fov={48} />}
      {shot === 1 && <Cam pos={[H.x + 2.4, H.h + 1.0, H.z + 3.6 - (t - ownerAt) * 0.25]} look={[H.x + 0.1, H.h - 0.75, H.z]} fov={36} />}
      {shot === 2 && <Cam pos={[PINS[1][0] + 1.3, 0.75, PINS[1][2] + 3.0 - (t - agentAt) * 0.25]} look={[PINS[1][0], 0.55, PINS[1][2] - 1]} fov={42} />}
      <Lagoon><City t={t} heroWindow={shot >= 1 ? seg(t, ownerAt + 0.3, 0.6) : 0} /><Bridge t={t} /></Lagoon>
      {shot === 0 && <Trail a={A} b={plane} lift={-0.4} p={1} />}
      <mesh position={plane}><sphereGeometry args={[0.24, 12, 12]} /><meshStandardMaterial color="#fff" emissive="#ffffff" emissiveIntensity={5} toneMapped={false} /></mesh>
      <mesh position={plane}><sphereGeometry args={[0.7, 16, 16]} /><meshBasicMaterial color="#fff4dc" transparent opacity={0.18} toneMapped={false} depthWrite={false} /></mesh>
      <mesh position={[plane[0] - 0.45, plane[1] + 0.05, plane[2]]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#ff5a4a" emissive="#ff3b2b" emissiveIntensity={Math.sin(t * 8) > 0 ? 5 : 0} toneMapped={false} /></mesh>
      <PulsePin p={PINS[1]} t={t} />
    </Frame>
  );
};

/* 2 · they all want the same thing: everything points at one home */
const S2 = () => {
  const t = useSec();
  const top: V3 = [H.x, H.h + 0.1, H.z];
  return (
    <Frame tod={0.75}>
      <Cam pos={[2 + t * 0.3, 8.5, 17 - t * 0.4]} look={[0, 2.4, CZ + 1]} fov={42} />
      <Lagoon><City t={t} dim={0.45 * seg(t, 0, 1.5)} heroWindow={1} /><Bridge t={t} /></Lagoon>
      <Trail a={[-12, 12, -30]} b={top} lift={2} p={seg(t, 0.2, 1.3, E.out)} />
      <Trail a={[PINS[1][0], 0.6, PINS[1][2]]} b={top} lift={2.5} p={seg(t, 0.45, 1.3, E.out)} />
      <Trail a={[BX, DECK + 0.3, 12]} b={top} lift={3} p={seg(t, 0.7, 1.3, E.out)} />
      <PulsePin p={PINS[1]} t={t} />
    </Frame>
  );
};

/* 3 · a home they can trust */
const S3 = () => {
  const t = useSec();
  const ang = 0.5 + t * 0.07, d = 10.5 - t * 0.5;
  return (
    <Frame tod={1} overlay={<><TopShade /><Reveal text="A home they" at={0.05} top={230} size={118} /><Reveal text="can *trust." at={0.5} top={360} size={118} /></>}>
      <Cam pos={[H.x + Math.sin(ang) * d, H.h + 0.6, H.z + Math.cos(ang) * d]} look={[H.x, H.h + 0.2, H.z]} fov={38} />
      <Lagoon><City t={t} dim={0.65} heroGold={seg(t, 0.3, 1.8, E.inOut)} /></Lagoon>
      <pointLight position={[H.x + 1, H.h + 1.2, H.z + 1.5]} intensity={18 * seg(t, 0.3, 1.8)} distance={9} color="#ffd48a" />
    </Frame>
  );
};

/* 4 · so we built a standard: a gold scan sweeps the city */
const S4 = () => {
  const t = useSec();
  const r = seg(t, 0.4, 2.2, E.out) * 13;
  return (
    <Frame tod={1}>
      <Cam pos={[0.5, 18 - t * 0.5, 12.5]} look={[0, 0, CZ + 1]} fov={44} />
      <Lagoon><City t={t} dim={0.5} heroGold={1} spread={0} /></Lagoon>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[H.x, 0.12, H.z]}><torusGeometry args={[Math.max(0.1, r), 0.1, 8, 160]} /><meshStandardMaterial color="#ffd48a" emissive="#ffc766" emissiveIntensity={4.5 * (1 - r / 14)} transparent opacity={1 - r / 14} toneMapped={false} /></mesh>
    </Frame>
  );
};

/* 5 · every home is visited, before it goes live */
const S5 = () => {
  const t = useSec();
  const ang = 1.0 + t * 0.06;
  return (
    <Frame tod={1}>
      <Cam pos={[H.x + Math.sin(ang) * 12, H.h + 3.2, H.z + Math.cos(ang) * 12]} look={[H.x, H.h + 0.6, H.z]} fov={40} />
      <Lagoon><City t={t} dim={0.55} heroGold={1} /></Lagoon>
      <Pin position={[H.x, H.h + 0.06 + (1 - seg(t, 0.1, 0.8, E.out)) * 6, H.z]} scale={0.7} />
      <Shield position={[H.x, H.h + 2.1 + Math.sin(t * 2) * 0.06, H.z]} rotation={[0, ang + Math.sin(t) * 0.25, 0]} scale={0.95 * seg(t, 0.9, 0.7, E.back)} />
    </Frame>
  );
};

/* 6 · guests request first, and pay only when the host says yes */
const S6 = () => {
  const t = useSec();
  const L = lines(VID)[6];
  const yesAt = (L.words?.find((x) => x.w.toLowerCase().startsWith("yes"))?.s ?? 3) + 0.12;
  const top: V3 = [H.x, H.h + 0.1, H.z];
  const from: V3[] = [[BX, DECK + 0.3, 9], [BX, DECK + 0.3, 17], [-14, 10, -26], [-9, 3, -20]];
  return (
    <Frame tod={1}>
      <Cam pos={[4.5 + t * 0.4, 9.5, 21 - t * 0.5]} look={[1.5, 2, CZ + 3]} fov={42} />
      <Lagoon><City t={t} dim={0.5} heroGold={1} /><Bridge t={t} /></Lagoon>
      {from.map((g, i) => <Trail key={`t${i}`} a={g} b={top} lift={3} p={seg(t, 0.2 + i * 0.25, 0.9, E.out)} />)}
      {from.map((g, i) => <mesh key={`r${i}`} position={g}><sphereGeometry args={[0.16, 12, 12]} /><meshStandardMaterial color="#fff2d0" emissive="#ffd48a" emissiveIntensity={3 * seg(t, 0.1 + i * 0.25, 0.3)} toneMapped={false} /></mesh>)}
      {t > yesAt && from.map((g, i) => <Coin key={`c${i}`} r={0.3} position={onArc(g, top, 3, ((t - yesAt) * 0.55 + i * 0.25) % 1)} rotation={[0.2, t * 3 + i, 0]} />)}
      {t > yesAt && <pointLight position={[H.x, H.h + 1, H.z + 1]} intensity={16 * seg(t, yesAt, 0.5)} distance={8} color="#ffd48a" />}
    </Frame>
  );
};

/* 7 · owners whole, managers from one place, agents credited (cuts land on the words) */
const S7 = () => {
  const t = useSec();
  const L = lines(VID)[7];
  const w = (word: string) => (L.words?.find((x) => x.w.toLowerCase().startsWith(word))?.s ?? 0) + 0.12;
  const mAt = w("managers") - 0.2, aAt = w("agents") - 0.2;
  const shot = t < mAt ? 0 : t < aAt ? 1 : 2;
  const hubTop: V3 = [HUB.x, HUB.h + 0.1, HUB.z];
  const heroTop: V3 = [H.x, H.h + 0.1, H.z];
  const ang = 0.3 + t * 0.06;
  return (
    <Frame tod={1}>
      {shot === 0 && <Cam pos={[H.x + Math.sin(ang) * 7.5, H.h + 1.6, H.z + Math.cos(ang) * 7.5]} look={[H.x, H.h * 0.6, H.z]} fov={38} />}
      {shot === 1 && <Cam pos={[HUB.x + 1.6, HUB.h + 8.5, HUB.z + 7.5 - (t - mAt) * 0.35]} look={[HUB.x, HUB.h * 0.4, HUB.z - 0.6]} fov={48} />}
      {shot === 2 && <Cam pos={[0.8, 2.6, 9.5 - (t - aAt) * 0.35]} look={[0.4, 1.0, SHORE - 2]} fov={44} />}
      <Lagoon><City t={t} dim={0.45} heroGold={1} managed={shot === 1 ? MANAGED.map((_, k) => seg(t, mAt + 0.8 + k * 0.25, 0.4)) : undefined} /></Lagoon>
      {shot === 0 && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[H.x, H.h + 0.12, H.z]}><torusGeometry args={[H.w * 0.85, 0.04, 8, 64]} /><Gold glow={0.8} /></mesh>}
      {shot === 0 && <pointLight position={[H.x + 1, H.h + 1, H.z + 1.5]} intensity={14} distance={8} color="#ffd48a" />}
      {shot === 1 && <mesh position={hubTop}><sphereGeometry args={[0.22, 16, 16]} /><Gold glow={0.8} /></mesh>}
      {shot === 1 && MANAGED.map((i, k) => <Trail key={k} a={hubTop} b={[CITY[i].x, CITY[i].h + 0.1, CITY[i].z]} lift={1.6} p={seg(t, mAt + 0.2 + k * 0.25, 0.7, E.out)} />)}
      {shot === 2 && PINS.map((p, i) => <PulsePin key={i} p={p} t={t + i * 0.3} s={1.1} />)}
      {shot === 2 && PINS.map((p, i) => {
        const k = seg(t, aAt + 0.4 + i * 0.35, 1.1, E.inOut);
        return k > 0 && k < 1 ? <Coin key={`c${i}`} r={0.26} position={onArc(heroTop, [p[0], 0.9, p[2]], 2.5, k)} rotation={[0.2, t * 3 + i, 0]} /> : null;
      })}
    </Frame>
  );
};

/* 8 · the door opens (its own set), then we push through into the home */
const DoorSet: React.FC<{ open: number; push: number }> = ({ open, push }) => (
  <Studio bg="#04060b" fog={[7, 20]} exposure={0.62}>
    <Cam pos={[0, 1.55, 6.2 - push * 5.6]} look={[0, 1.42, 0]} fov={40} />
    {/* the warm room behind the door, seen only through the doorway */}
    <mesh position={[0, 1.8, -2.6]}><planeGeometry args={[7, 5]} /><meshStandardMaterial color="#ffd9a0" emissive="#ffcf8a" emissiveIntensity={2.6 * open} toneMapped={false} /></mesh>
    <pointLight position={[0, 1.7, -1.4]} intensity={70 * open} distance={9} color="#ffcf8a" />
    {/* the front wall with its doorway */}
    {[[-3.52, 1.6, 5, 3.2], [3.52, 1.6, 5, 3.2]].map(([x, y, w, h]) => <mesh key={x} position={[x, y * 1.25, -0.1]} receiveShadow><boxGeometry args={[w, h * 1.25, 0.2]} /><meshStandardMaterial color="#0d121c" roughness={0.85} /></mesh>)}
    <mesh position={[0, 3.6, -0.1]}><boxGeometry args={[2.1, 1.0, 0.2]} /><meshStandardMaterial color="#0d121c" roughness={0.85} /></mesh>
    {[-0.92, 0.92].map((x) => <mesh key={x} position={[x, 1.55, 0]} castShadow><boxGeometry args={[0.2, 3.1, 0.32]} /><meshStandardMaterial color="#121826" roughness={0.4} metalness={0.5} /></mesh>)}
    <mesh position={[0, 3.08, 0]}><boxGeometry args={[2.04, 0.2, 0.32]} /><meshStandardMaterial color="#121826" roughness={0.4} metalness={0.5} /></mesh>
    {/* the door swings in, away from us */}
    <group position={[-0.82, 0, -0.02]} rotation={[0, open * 1.7, 0]}>
      <mesh position={[0.82, 1.5, 0]} castShadow><boxGeometry args={[1.64, 3.0, 0.08]} /><meshStandardMaterial color={P.ink} roughness={0.35} metalness={0.35} /></mesh>
      <mesh position={[1.44, 1.45, 0.07]}><sphereGeometry args={[0.06, 16, 16]} /><Gold rough={0.15} /></mesh>
      <group position={[0.82, 2.1, 0.05]} scale={0.32}><Mark stem="gold" depth={2} /></group>
    </group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2]} receiveShadow><planeGeometry args={[30, 30]} /><meshStandardMaterial color="#0a0e16" roughness={0.35} metalness={0.5} /></mesh>
    {/* light spilling out across the floor */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 1.7]}><planeGeometry args={[1.64, 3.4]} /><meshStandardMaterial color="#ffcf8a" emissive="#ffcf8a" emissiveIntensity={0.9 * open} transparent opacity={0.5 * open} toneMapped={false} /></mesh>
    <mesh position={[0, 1.5, 0.3]}><planeGeometry args={[1.64, 3.0]} /><meshBasicMaterial color="#ffcf8a" transparent opacity={0.12 * open} toneMapped={false} /></mesh>
  </Studio>
);
const S8 = () => {
  const t = useSec();
  const L = lines(VID)[8];
  const doorAt = (L.words?.find((x) => x.w.toLowerCase().startsWith("door"))?.s ?? 1.9) + 0.12;
  const open = seg(t, doorAt - 0.35, 1.2, E.inOut);
  const push = seg(t, doorAt + 0.1, 1.6, E.inOut);
  const into = seg(t, doorAt + 1.0, 0.7, E.inOut);
  return (
    <AbsoluteFill style={{ background: "#04060b" }}>
      <DoorSet open={open} push={push} />
      <Vignette />
      <AbsoluteFill style={{ opacity: into }}>
        <Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(1.25 - into * 0.15) }} />
        <AbsoluteFill style={{ background: "#ffcf8a", opacity: 0.35 * (1 - into) }} />
      </AbsoluteFill>
      <Grain />
    </AbsoluteFill>
  );
};

/* 9 · dawn over the lagoon: Lagos, verified */
const S9 = () => {
  const t = useSec();
  return (
    <AbsoluteFill>
    <Frame tod={1.45 + t * 0.18} hz={52} overlay={<><TopShade /><Reveal text="Lagos," at={0.05} top={230} size={150} /><Reveal text="*verified." at={0.45} top={380} size={150} /></>}>
      <Cam pos={[5.8 - t * 0.2, 2.0 + t * 0.15, 34 - t * 0.9]} look={[3.6, 2.8, -7]} fov={44} />
      <Lagoon opacity={0.66}><City t={t} dim={0.15} heroGold={1} spread={seg(t, 0, 2.6, E.inOut)} /><Bridge t={t} /></Lagoon>
    </Frame>
    <AbsoluteFill style={{ opacity: 1 - seg(t, 0, 0.7, E.inOut) }}><Img src={staticFile("img/hero-sample-living.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", scale: "1.1" }} /></AbsoluteFill>
    </AbsoluteFill>
  );
};

/* 10 · signature */
const S10 = () => {
  const t = useSec();
  const p = seg(t, 0, 1.6, E.out);
  return (
    <AbsoluteFill>
      <Sky tod={1.9} />
      <AbsoluteFill style={{ background: "#05070c", opacity: 0.84 }} />
      <Studio sky="#05070c" fog={[30, 60]} exposure={1.05}>
        <Cam pos={[0, 0, 9]} look={[0, 0.8, 0]} fov={34} />
        <Mark position={[0, 1.6, 0]} rotation={[0.06, (1 - p) * Math.PI * 1.5 + Math.sin(t * 0.7) * 0.12, 0]} scale={1.45 * (0.75 + 0.25 * p)} stem="gold" depth={8} />
        <pointLight position={[0, 3, 4]} intensity={25} distance={12} color="#ffe2b0" />
      </Studio>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1180, textAlign: "center", fontFamily: SERIF, fontSize: 120, letterSpacing: ".04em", color: C.paper, opacity: ease(t, 0.7, 0.8), filter: `blur(${(1 - ease(t, 0.7, 0.8)) * 12}px)` }}>HAMLET.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1340, textAlign: "center", fontFamily: SERIF, fontSize: 64, color: GOLD, opacity: ease(t, 1.3, 0.8) }}>Your stay, sorted.</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 1520, textAlign: "center", fontFamily: SANS, fontWeight: 700, fontSize: 40, color: C.paper, opacity: ease(t, 2.0, 0.6) }}>hamlet.rest</div>
      <Vignette />
      <Grain />
    </AbsoluteFill>
  );
};

export const HeroFilm: React.FC = () => {
  const L = lines(VID);
  const at = (i: number, d = 0) => L[i].start - 0.12 + d;
  const sfx: Sfx[] = [
    { at: at(1, 0.2), name: "swoosh", vol: 0.25 },
    { at: at(2, 0.3), name: "chime", vol: 0.2 },
    { at: at(4, 0.4), name: "riser", vol: 0.25 }, { at: at(4, 0.5), name: "glass", vol: 0.3 },
    { at: at(5, 0.6), name: "land", vol: 0.4 }, { at: at(5, 1.0), name: "chime", vol: 0.25 },
    { at: at(8, 1.6), name: "door", vol: 0.5 },
    { at: at(10, 0.6), name: "glass", vol: 0.35 },
  ];
  return (
    <AbsoluteFill style={{ background: "#05070c" }}>
      <Beats vid={VID}>{[<S0 />, <S1 />, <S2 />, <S3 />, <S4 />, <S5 />, <S6 />, <S7 />, <S8 />, <S9 />, <S10 />]}</Beats>
      <Captions vid={VID} until={L[10].start - 0.12} skip={[3, 9]} />
      <Soundtrack vid={VID} sfx={sfx} musicGain={0.6} />
    </AbsoluteFill>
  );
};
