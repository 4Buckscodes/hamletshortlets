// Ade, the HAMLET Keyholder, as a 3D vinyl-toy figure. Rendered as transparent stills for social posts.
import React, { useEffect, useMemo, useState } from "react";
import { continueRender, delayRender, staticFile, useVideoConfig } from "remotion";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, RoundedBox } from "@react-three/drei";

type V3 = [number, number, number];
export type Outfit = "senator" | "daily" | "weekend" | "agbada";
export type Pose = "point" | "thumb" | "present" | "key";
export type Expr = "smile" | "grin" | "flat";

const SKIN = "#8a5a3c", HAIR = "#17100d", GOLD = "#d9ad55", NAVY = "#0b2d4c";
const OUT: Record<Outfit, { robe: string; trim: string; trousers: string; shoe: string; sleeve: number; hem: number; flare: number }> = {
  senator: { robe: "#235283", trim: GOLD, trousers: "#235283", shoe: "#6b3f22", sleeve: 0.17, hem: 0.62, flare: 0.78 },
  daily: { robe: "#6f8259", trim: "#e9d9a8", trousers: "#6f8259", shoe: "#f1ede2", sleeve: 0.17, hem: 0.78, flare: 0.72 },
  weekend: { robe: "#efe6d0", trim: "#c47a4a", trousers: NAVY, shoe: "#f1ede2", sleeve: 0.17, hem: 0.72, flare: 0.72 },
  agbada: { robe: "#f7f2e4", trim: GOLD, trousers: "#e8dfc6", shoe: "#6b3f22", sleeve: 0.27, hem: 0.36, flare: 1.08 },
};

// Arms: shoulder -> elbow -> hand, hand kind, hand roll. Viewer's right is +x.
type Arm = { e: V3; h: V3; kind: "fist" | "point" | "thumb" | "open" | "key"; rot?: V3 };
const SH: [V3, V3] = [[-0.5, 1.86, 0], [0.5, 1.86, 0]];
const POSES: Record<Pose, [Arm, Arm]> = {
  point: [{ e: [-0.7, 1.38, 0.08], h: [-0.74, 0.98, 0.16], kind: "fist" }, { e: [1.0, 1.84, 0.12], h: [1.5, 1.9, 0.2], kind: "point" }],
  thumb: [{ e: [-0.7, 1.38, 0.08], h: [-0.74, 0.98, 0.16], kind: "fist" }, { e: [0.86, 1.36, 0.3], h: [0.78, 1.78, 0.62], kind: "thumb" }],
  present: [{ e: [-0.98, 1.44, 0.18], h: [-1.34, 1.6, 0.34], kind: "open", rot: [0, 0, 1.2] }, { e: [0.98, 1.44, 0.18], h: [1.34, 1.6, 0.34], kind: "open", rot: [0, 0, -1.2] }],
  key: [{ e: [-0.86, 1.34, 0.32], h: [-0.52, 1.66, 0.66], kind: "key" }, { e: [0.98, 1.98, 0.06], h: [1.04, 2.5, 0.12], kind: "open" }],
};

const Skin = () => <meshPhysicalMaterial color={SKIN} roughness={0.42} clearcoat={0.35} clearcoatRoughness={0.35} sheen={0.3} sheenColor="#ffcfa8" />;
const Hair = () => <meshPhysicalMaterial color={HAIR} roughness={0.8} sheen={0.6} sheenColor="#4a3a30" />;
const Cloth: React.FC<{ c: string }> = ({ c }) => <meshPhysicalMaterial color={c} roughness={0.62} sheen={0.5} sheenRoughness={0.5} sheenColor={c} />;
const Gold = () => <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.2} envMapIntensity={1.8} />;
const Gloss: React.FC<{ c: string }> = ({ c }) => <meshPhysicalMaterial color={c} roughness={0.15} clearcoat={1} clearcoatRoughness={0.05} />;

/** Capsule between two points. */
const Limb: React.FC<{ a: V3; b: V3; r: number; children: React.ReactNode }> = ({ a, b, r, children }) => {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    return { pos: A.clone().add(B).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length() };
  }, [a, b]);
  return <mesh position={pos} quaternion={quat} castShadow><capsuleGeometry args={[r, len, 12, 24]} />{children}</mesh>;
};

export const Key: React.FC = () => (
  <group rotation={[0, 0, 0.18]} scale={0.95}>
    <mesh position={[0, 0.62, 0]} castShadow><torusGeometry args={[0.2, 0.065, 24, 48]} /><Gold /></mesh>
    <mesh position={[0, 0.62, 0]}><cylinderGeometry args={[0.05, 0.05, 0.06, 24]} /><Gold /></mesh>
    <mesh position={[0, 0.1, 0]} castShadow><cylinderGeometry args={[0.045, 0.045, 0.8, 24]} /><Gold /></mesh>
    <RoundedBox args={[0.16, 0.07, 0.06]} radius={0.015} position={[0.08, -0.12, 0]}><Gold /></RoundedBox>
    <RoundedBox args={[0.11, 0.06, 0.06]} radius={0.015} position={[0.06, -0.24, 0]}><Gold /></RoundedBox>
  </group>
);

const Hand: React.FC<{ kind: Arm["kind"]; at: V3; dir: V3; rot?: V3 }> = ({ kind, at, dir, rot = [0, 0, 0] }) => {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...dir).normalize()), [dir]);
  if (kind === "point") return (
    <group position={at}>
      <mesh castShadow scale={[1, 0.9, 0.9]}><sphereGeometry args={[0.17, 32, 24]} /><Skin /></mesh>
      <mesh position={[0.2, 0.04, 0.04]} rotation={[0, 0, -Math.PI / 2]} castShadow><capsuleGeometry args={[0.055, 0.2, 8, 16]} /><Skin /></mesh>
      <mesh position={[0.02, 0.13, 0.08]} rotation={[0, 0, -0.5]} castShadow><capsuleGeometry args={[0.05, 0.08, 8, 16]} /><Skin /></mesh>
    </group>
  );
  if (kind === "thumb") return (
    <group position={at}>
      <mesh castShadow scale={[1, 0.95, 0.9]}><sphereGeometry args={[0.17, 32, 24]} /><Skin /></mesh>
      <mesh position={[0, 0.2, 0.04]} castShadow><capsuleGeometry args={[0.058, 0.14, 8, 16]} /><Skin /></mesh>
    </group>
  );
  if (kind === "open") return (
    <group position={at} rotation={rot}>
      <mesh castShadow scale={[1, 1, 0.55]}><sphereGeometry args={[0.18, 32, 24]} /><Skin /></mesh>
      {[-0.11, -0.037, 0.037, 0.11].map((x, i) => (
        <mesh key={i} position={[x, 0.2 + (i === 1 || i === 2 ? 0.02 : 0), 0]} rotation={[0, 0, -x * 1.2]} castShadow><capsuleGeometry args={[0.04, 0.13, 8, 12]} /><Skin /></mesh>
      ))}
      <mesh position={[-0.17, 0.02, 0.02]} rotation={[0, 0, 0.9]} castShadow><capsuleGeometry args={[0.045, 0.1, 8, 12]} /><Skin /></mesh>
    </group>
  );
  return (
    <group position={at}>
      <mesh castShadow quaternion={q}><sphereGeometry args={[0.17, 32, 24]} /><Skin /></mesh>
      {kind === "key" && <group position={[0.04, 0.1, 0.12]}><Key /></group>}
    </group>
  );
};

// z of the head surface at (x, y), head radius 0.66 scaled [1, 1.04, 0.94]
const sz = (x: number, y: number) => 0.94 * Math.sqrt(Math.max(0, 0.4356 - x * x - (y / 1.04) ** 2));

const Face: React.FC<{ expr: Expr }> = ({ expr }) => (
  <group>
    {/* eyes */}
    {[-0.22, 0.22].map((x) => (
      <group key={x} position={[x, 0.08, sz(x, 0.08) - 0.03]} rotation={[0, x * 0.9, 0]}>
        <mesh scale={[1, 1.28, 0.55]}><sphereGeometry args={[0.1, 32, 24]} /><Gloss c="#0c0806" /></mesh>
        <mesh position={[0.03, 0.05, 0.045]}><sphereGeometry args={[0.028, 16, 12]} /><meshBasicMaterial color="#ffffff" /></mesh>
        <mesh position={[-0.03, -0.045, 0.045]}><sphereGeometry args={[0.012, 12, 8]} /><meshBasicMaterial color="#ffffff" /></mesh>
      </group>
    ))}
    {/* brows */}
    {[-0.22, 0.22].map((x, i) => {
      const raise = expr === "flat" && i === 0 ? 0.08 : expr === "grin" ? 0.03 : 0;
      const tilt = expr === "flat" ? (i === 0 ? 0.3 : -0.05) : i === 0 ? 0.14 : -0.14;
      const y = 0.3 + raise;
      return <mesh key={x} position={[x, y, sz(x, y) + 0.005]} rotation={[-0.35, x * 0.9, Math.PI / 2 + tilt]}><capsuleGeometry args={[0.036, 0.16, 8, 12]} /><Hair /></mesh>;
    })}
    {/* nose */}
    <mesh position={[0, -0.06, sz(0, -0.06) + 0.01]} scale={[1.35, 0.9, 0.9]}><sphereGeometry args={[0.075, 24, 16]} /><Skin /></mesh>
    {/* cheeks */}
    {[-0.36, 0.36].map((x) => <mesh key={x} position={[x, -0.08, sz(x, -0.08) - 0.01]} rotation={[0, x * 1.1, 0]} scale={[1, 0.6, 0.3]}><sphereGeometry args={[0.09, 16, 12]} /><meshStandardMaterial color="#d0645a" transparent opacity={0.45} roughness={0.6} /></mesh>)}
    {/* moustache */}
    <mesh position={[0, -0.155, sz(0, -0.155) - 0.005]} rotation={[0.3, 0, Math.PI / 2]} scale={[1, 1, 0.6]}><capsuleGeometry args={[0.035, 0.2, 8, 16]} /><Hair /></mesh>
    {/* mouth */}
    {expr === "smile" && <mesh position={[0, -0.21, sz(0, -0.21) - 0.01]} rotation={[0.35, 0, Math.PI]}><torusGeometry args={[0.12, 0.03, 12, 32, Math.PI]} /><meshStandardMaterial color="#3a1510" roughness={0.5} /></mesh>}
    {expr === "flat" && <mesh position={[0.02, -0.26, sz(0, -0.26)]} rotation={[0.35, 0, Math.PI / 2 + 0.1]}><capsuleGeometry args={[0.028, 0.15, 8, 12]} /><meshStandardMaterial color="#3a1510" roughness={0.5} /></mesh>}
    {expr === "grin" && (
      <group position={[0, -0.22, sz(0, -0.22) - 0.02]} rotation={[0.35, 0, 0]}>
        <mesh scale={[1, 0.8, 0.4]}><sphereGeometry args={[0.19, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshStandardMaterial color="#2a0f0c" roughness={0.6} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0.0, 0.004]} scale={[1, 0.3, 0.42]}><sphereGeometry args={[0.18, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshStandardMaterial color="#fbf8ee" roughness={0.3} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -0.1, 0.02]} scale={[1, 0.45, 0.5]}><sphereGeometry args={[0.09, 16, 12]} /><meshStandardMaterial color="#c4574e" roughness={0.5} /></mesh>
      </group>
    )}
  </group>
);

export const AdeFigure: React.FC<{ outfit: Outfit; pose: Pose; expr: Expr }> = ({ outfit, pose, expr }) => {
  const o = OUT[outfit];
  const robe = useMemo(() => {
    const top = 1.95, hem = o.hem, f = o.flare;
    const pts = [new THREE.Vector2(0.001, top + 0.02), new THREE.Vector2(0.3, top), new THREE.Vector2(0.52, top - 0.08), new THREE.Vector2(0.6, top - 0.3),
      new THREE.Vector2(0.62, 1.4), new THREE.Vector2(f * 0.92, (1.4 + hem) / 2), new THREE.Vector2(f, hem + 0.04), new THREE.Vector2(f - 0.02, hem), new THREE.Vector2(0.001, hem)];
    const g = new THREE.LatheGeometry(pts.reverse(), 64); g.scale(1, 1, 0.72); return g;
  }, [o.hem, o.flare]);
  const arms = POSES[pose];
  return (
    <group>
      {/* legs + shoes */}
      {[-0.2, 0.2].map((x) => (
        <group key={x}>
          <Limb a={[x, 0.16, 0]} b={[x, o.hem - 0.02, 0]} r={0.13}><Cloth c={o.trousers} /></Limb>
          <mesh position={[x * 1.1, 0.1, 0.08]} scale={[1, 0.62, 1.45]} castShadow><sphereGeometry args={[0.17, 32, 16]} /><Gloss c={o.shoe} /></mesh>
        </group>
      ))}
      {/* robe */}
      <mesh geometry={robe} castShadow receiveShadow><Cloth c={o.robe} /></mesh>
      {/* hem band */}
      <mesh position={[0, o.hem + 0.06, 0]} scale={[1, 0.72, 1]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[o.flare - 0.02, 0.022, 12, 64]} /><meshStandardMaterial color={outfit === "agbada" ? NAVY : o.trim} roughness={0.4} metalness={outfit === "senator" ? 0.7 : 0.1} /></mesh>
      {/* neckline + placket */}
      <mesh position={[0, 1.93, 0.02]} rotation={[Math.PI / 2 - 0.15, 0, 0]} scale={[1, 0.8, 1]}><torusGeometry args={[0.26, 0.035, 12, 48]} />{outfit === "senator" || outfit === "agbada" ? <Gold /> : <Cloth c={o.trim} />}</mesh>
      {outfit === "agbada" ? (
        <group position={[0, 1.55, 0.44]} rotation={[-0.06, 0, 0]}>
          <RoundedBox args={[0.42, 0.62, 0.04]} radius={0.04}><meshPhysicalMaterial color={NAVY} roughness={0.5} sheen={0.6} /></RoundedBox>
          <mesh position={[0, 0.02, 0.03]} rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[0.17, 0.17, 0.02]} /><Gold /></mesh>
        </group>
      ) : (
        <group position={[0, 1.6, 0.44]} rotation={[-0.08, 0, 0]}>
          {[0, 1, 2].map((i) => <mesh key={i} position={[0, 0.12 - i * 0.14, 0]}><sphereGeometry args={[0.03, 16, 12]} />{outfit === "weekend" ? <meshStandardMaterial color={o.trim} /> : <Gold />}</mesh>)}
        </group>
      )}
      {/* arms */}
      {arms.map((a, i) => {
        const s = SH[i];
        const dir: V3 = [a.h[0] - a.e[0], a.h[1] - a.e[1], a.h[2] - a.e[2]];
        return (
          <group key={i}>
            <Limb a={s} b={a.e} r={o.sleeve}><Cloth c={o.robe} /></Limb>
            <mesh position={a.e} castShadow><sphereGeometry args={[o.sleeve, 24, 16]} /><Cloth c={o.robe} /></mesh>
            <Limb a={a.e} b={[a.e[0] + dir[0] * 0.72, a.e[1] + dir[1] * 0.72, a.e[2] + dir[2] * 0.72]} r={o.sleeve * (outfit === "agbada" ? 1.05 : 0.92)}><Cloth c={o.robe} /></Limb>
            <mesh position={[a.e[0] + dir[0] * 0.78, a.e[1] + dir[1] * 0.78, a.e[2] + dir[2] * 0.78]} rotation={[0, 0, 0]}>
              <sphereGeometry args={[o.sleeve * 0.95, 20, 12]} /><meshStandardMaterial color={outfit === "senator" ? GOLD : o.robe} metalness={outfit === "senator" ? 0.8 : 0} roughness={0.35} />
            </mesh>
            <Hand kind={a.kind} at={a.h} dir={dir} rot={a.rot} />
          </group>
        );
      })}
      {/* neck + head */}
      <mesh position={[0, 2.0, 0]}><cylinderGeometry args={[0.2, 0.22, 0.2, 24]} /><Skin /></mesh>
      <group position={[0, 2.62, 0.02]}>
        <mesh castShadow scale={[1, 1.04, 0.94]}><sphereGeometry args={[0.66, 64, 48]} /><Skin /></mesh>
        {[-0.66, 0.66].map((x) => <mesh key={x} position={[x, 0.02, -0.04]} scale={[0.6, 1, 0.8]}><sphereGeometry args={[0.15, 24, 16]} /><Skin /></mesh>)}
        {/* hair cap */}
        <mesh position={[0, 0.02, -0.01]} scale={[1.035, 1.06, 0.99]} rotation={[-0.42, 0, 0]}><sphereGeometry args={[0.67, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.4]} /><Hair /></mesh>
        {/* beard */}
        <mesh position={[0, -0.04, 0.0]} scale={[1.02, 1.03, 0.98]} rotation={[0.42, 0, 0]}><sphereGeometry args={[0.665, 64, 32, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.6, Math.PI * 0.4]} /><Hair /></mesh>
        <Face expr={expr} />
        {outfit === "agbada" && (
          <group position={[0, 0.5, -0.04]} rotation={[-0.12, 0, 0.05]}>
            <mesh castShadow><cylinderGeometry args={[0.6, 0.66, 0.34, 48]} /><meshPhysicalMaterial color={NAVY} roughness={0.55} sheen={0.8} sheenColor="#6f8fb8" /></mesh>
            <mesh position={[0, 0.17, 0]} scale={[1, 0.3, 1]}><sphereGeometry args={[0.6, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshPhysicalMaterial color={NAVY} roughness={0.55} sheen={0.8} sheenColor="#6f8fb8" /></mesh>
            <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.655, 0.03, 12, 64]} /><Gold /></mesh>
          </group>
        )}
      </group>
    </group>
  );
};

const Renderer: React.FC = () => {
  const { gl } = useThree();
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  return null;
};

const Cam: React.FC<{ pos: V3; look: V3; fov: number }> = ({ pos, look, fov }) => {
  const { camera } = useThree();
  camera.position.set(...pos);
  (camera as THREE.PerspectiveCamera).fov = fov;
  (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  camera.lookAt(...look);
  return null;
};

/** Loads a texture before the 3D scene mounts (Remotion's ThreeCanvas does not redraw on its own). */
const usePreloadedTexture = (file: string | null) => {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [handle] = useState(() => (file ? delayRender("texture " + file) : null));
  useEffect(() => {
    if (!file || handle === null) return;
    new THREE.TextureLoader().load(staticFile(file), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; setTex(t); continueRender(handle); });
  }, [file, handle]);
  return tex;
};

/** A listing photo printed on cardboard, folded corner, tape, propped on a stick. */
const Printout: React.FC<{ tex: THREE.Texture }> = ({ tex }) => {
  const w = 2.7, h = 1.8, c = 0.62, b = 0.07;
  const { board, photo, flap } = useMemo(() => {
    const shape = (W: number, H: number, C: number, o = 0) => {
      const sh = new THREE.Shape(); sh.moveTo(-o, -o); sh.lineTo(W + o, -o); sh.lineTo(W + o, H - C); sh.lineTo(W - C, H + o); sh.lineTo(-o, H + o); sh.closePath(); return sh;
    };
    const board = new THREE.ExtrudeGeometry(shape(w, h, c, b), { depth: 0.05, bevelEnabled: false });
    const photo = new THREE.ShapeGeometry(shape(w, h, c));
    const uv = photo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w, uv.getY(i) / h);
    const f = new THREE.Shape(); f.moveTo(w - c, h); f.lineTo(w, h - c); f.lineTo(w - c * 0.92, h - c * 0.92); f.closePath();
    return { board, photo, flap: new THREE.ShapeGeometry(f) };
  }, []);
  const card = <meshStandardMaterial color="#b98a55" roughness={0.9} />;
  return (
    <group>
      <group position={[-w / 2, 0.42, 0]} rotation={[0, 0, -0.045]}>
        <mesh geometry={board} position={[0, 0, -0.055]} castShadow receiveShadow>{card}</mesh>
        <mesh geometry={photo} position={[0, 0, 0.004]}><meshStandardMaterial map={tex} roughness={0.35} /></mesh>
        <mesh geometry={flap} position={[0, 0, 0.012]} castShadow><meshStandardMaterial color="#a8794a" roughness={0.85} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0.9, h + 0.02, 0.01]} rotation={[0, 0, 0.12]}><boxGeometry args={[0.55, 0.16, 0.01]} /><meshStandardMaterial color="#efe3c2" transparent opacity={0.75} roughness={0.3} /></mesh>
      </group>
      {/* stick prop behind */}
      <Limb a={[0.7, 1.6, -0.12]} b={[1.5, 0.05, -1.0]} r={0.055}><meshStandardMaterial color="#8b5a2b" roughness={0.8} /></Limb>
      {/* bricks */}
      {[-0.75, 0.65].map((x) => <RoundedBox key={x} args={[0.5, 0.42, 0.3]} radius={0.03} position={[x, 0.21, 0.12]} castShadow><meshStandardMaterial color="#a4492f" roughness={0.85} /></RoundedBox>)}
    </group>
  );
};

export type AdeToyProps = { outfit: Outfit; pose: Pose; expr: Expr; turn: number; scene?: "solo" | "printout" | "key" };

/** Transparent 1200x1500 still of Ade. */
export const AdeToy: React.FC<AdeToyProps> = ({ outfit, pose, expr, turn, scene = "solo" }) => {
  const { width, height } = useVideoConfig();
  const tex = usePreloadedTexture(scene === "printout" ? "img/pool-1.jpg" : null);
  if (scene === "printout" && !tex) return null;
  return (
  <ThreeCanvas width={width} height={height} style={{ position: "absolute", inset: 0 }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} shadows dpr={1}>
    <Renderer />
    {scene === "solo" && <Cam pos={[0, 1.75, 9.4]} look={[0, 1.62, 0]} fov={26} />}
    {scene === "printout" && <Cam pos={[0.3, 2.2, 12]} look={[0.3, 1.5, 0]} fov={29} />}
    {scene === "key" && <Cam pos={[0, 0, 4]} look={[0, 0, 0]} fov={30} />}
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={3.2} color="#fff3e0" position={[0, 6, 5]} scale={[10, 3, 1]} />
      <Lightformer form="rect" intensity={2.2} color="#ffe2b0" position={[-6, 2, 3]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
      <Lightformer form="rect" intensity={1.8} color="#b9ccff" position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} />
      <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[0, 1, 10]} scale={[12, 8, 1]} />
      <Lightformer form="ring" intensity={2.5} color="#ffffff" position={[3, 4, 6]} scale={2} />
    </Environment>
    <ambientLight intensity={0.35} />
    <directionalLight position={[4, 8, 6]} intensity={2.2} color="#fff2dc" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={6} />
    <directionalLight position={[-5, 3, -4]} intensity={1.6} color="#cfe0ff" />
    {scene === "key" ? (
      <group rotation={[0.25, turn, -0.5]} scale={1.55} position={[-0.1, -0.35, 0]}><Key /></group>
    ) : (
      <>
        <group position={[scene === "printout" ? -2.0 : 0, 0, scene === "printout" ? 0.4 : 0]} rotation={[0, turn, 0]}>
          <AdeFigure outfit={outfit} pose={pose} expr={expr} />
        </group>
        {scene === "printout" && <group position={[1.85, 0, -0.3]} rotation={[0, -0.3, 0]} scale={1.3}><Printout tex={tex!} /></group>}
        <ContactShadows position={[0, 0.005, 0]} opacity={0.55} scale={scene === "printout" ? 12 : 6} blur={2.6} far={3} frames={1} resolution={512} />
      </>
    )}
  </ThreeCanvas>
);
};
