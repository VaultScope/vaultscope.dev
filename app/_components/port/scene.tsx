"use client";

// Tower crane, rigid truck and a black 20 ft OCD container in a white studio.
// Units are metres. The crane stands at the origin; at slew 0 the jib points along +x.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";
import {
  BrightnessContrast,
  ChromaticAberration,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import type { MotionValue } from "motion/react";
import {
  C_H, C_LEN, C_W, DECK_TOP, DROP_R, GROUND_BOTTOM, HOOK_DROP, MAST_TOP, PICK_R, ROPE_TOP, SLEW_END, SLING,
  clamp01, lerp, smooth, stateAt,
} from "./timeline";
import {
  makeBanner, makeConcrete, makeContainerDoor, makeContainerSide, makeDoorBadge, makeGrilleBadge, makeHazard, makeTread, makeWood,
} from "./textures";

type V3 = [number, number, number];
type Seg = [number, number, number, number, number, number, number]; // a.xyz, b.xyz, thickness

const PAD_TOP = 0.4;
const MAST_W = 1.9;
const SECTIONS = 16;
const SECTION_H = (MAST_TOP - PAD_TOP) / SECTIONS;
const JIB_Y = MAST_TOP + 2.2; // bottom chords of the jib
const JIB_H = 1.8;
const JIB_HALF = 0.8;
const JIB_START = 1.3;
const JIB_PANEL = 2.5;
const JIB_PANELS = 22;
const APEX_Y = MAST_TOP + 12;
const TIRE_R = 0.5;

/* ------------------------------------------------------------------ geometry helpers */

function corrugated(len: number, height: number, pitch: number, depth: number) {
  const n = Math.max(1, Math.round(len / pitch));
  const p = len / n;
  const prof: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const b = i * p;
    prof.push([b, 0], [b + 0.3 * p, 0], [b + 0.5 * p, -depth], [b + 0.8 * p, -depth]);
  }
  prof.push([len, 0]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  prof.forEach(([u, d], k) => {
    pos.push(u - len / 2, -height / 2, d, u - len / 2, height / 2, d);
    uv.push(u / len, 0, u / len, 1);
    if (k > 0) {
      const a = (k - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function lathe(points: [number, number][], segments = 48) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  g.rotateX(Math.PI / 2); // axis along z
  return g;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function segTransform(ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number) {
  _a.set(ax, ay, az);
  _b.set(bx, by, bz);
  _d.subVectors(_b, _a);
  const len = _d.length() || 1e-4;
  _q.setFromUnitVectors(UP, _d.divideScalar(len));
  _a.add(_b).multiplyScalar(0.5);
  _s.set(t, len, t);
  return { pos: _a, quat: _q, scale: _s };
}

function placeSeg(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const { pos, quat, scale } = segTransform(a.x, a.y, a.z, b.x, b.y, b.z, t);
  o.position.copy(pos);
  o.quaternion.copy(quat);
  o.scale.copy(scale);
}

const rotY = (x: number, y: number, z: number, ang: number, out = new THREE.Vector3()) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return out.set(x * c + z * s, y, -x * s + z * c);
};

/* ------------------------------------------------------------------ assets */

function makeAssets() {
  const tex = {
    side: makeContainerSide(),
    door: makeContainerDoor(),
    tread: makeTread(),
    concrete: makeConcrete(),
    wood: makeWood(),
    hazard: makeHazard(),
    banner: makeBanner(),
    grille: makeGrilleBadge(),
    doorBadge: makeDoorBadge(),
  };
  tex.tread.wrapS = THREE.RepeatWrapping;
  tex.tread.repeat.set(3, 1);

  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const phy = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
  const containerBase = { color: "#17181a", roughness: 0.5, metalness: 0.2, clearcoat: 0.2, clearcoatRoughness: 0.4, envMapIntensity: 1 };

  const m = {
    crane: phy({ color: "#f0b400", roughness: 0.42, metalness: 0.12, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    craneShade: phy({ color: "#d99f00", roughness: 0.5, metalness: 0.12, clearcoat: 0.2 }),
    steelDark: std({ color: "#36383b", roughness: 0.48, metalness: 0.65 }),
    rope: std({ color: "#3a3b3d", roughness: 0.32, metalness: 0.9 }),
    galv: std({ color: "#b4b8bc", roughness: 0.32, metalness: 0.92 }),
    grating: std({ color: "#7c8085", roughness: 0.65, metalness: 0.55 }),
    concrete: std({ map: tex.concrete, roughness: 0.92 }),
    counterweight: std({ map: tex.concrete, color: "#e2ded6", roughness: 0.94 }),
    glass: phy({ color: "#0d1015", roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1 }),
    paint: phy({ color: "#8657f0", roughness: 0.3, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.05 }),
    blackPlastic: std({ color: "#161618", roughness: 0.62, metalness: 0.05 }),
    blackGloss: phy({ color: "#0b0b0c", roughness: 0.22, metalness: 0.1, clearcoat: 0.8 }),
    chassis: phy({ color: "#141416", roughness: 0.4, metalness: 0.35, clearcoat: 0.4 }),
    rubber: std({ color: "#1b1b1c", roughness: 0.9, bumpMap: tex.tread, bumpScale: 3 }),
    rubberSide: std({ color: "#1d1d1e", roughness: 0.8 }),
    alu: std({ color: "#d3d6da", roughness: 0.2, metalness: 1 }),
    brushed: std({ color: "#b9bdc2", roughness: 0.35, metalness: 1 }),
    containerSide: phy({ ...containerBase, color: "#ffffff", map: tex.side, flatShading: true }),
    containerDoor: phy({ ...containerBase, color: "#ffffff", map: tex.door }),
    containerPaint: phy(containerBase),
    containerFlat: phy({ ...containerBase, flatShading: true }),
    containerHole: std({ color: "#050505", roughness: 0.8 }),
    wood: std({ map: tex.wood, roughness: 0.86 }),
    hazard: std({ map: tex.hazard, roughness: 0.5 }),
    banner: std({ map: tex.banner, roughness: 0.75 }),
    grilleBadge: std({ map: tex.grille, transparent: true, roughness: 0.4, metalness: 0.2 }),
    doorBadge: phy({ map: tex.doorBadge, transparent: true, roughness: 0.3, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2 }),
    lampWhite: std({ color: "#ffffff", emissive: "#fff6e8", emissiveIntensity: 2.4 }),
    lampAmber: std({ color: "#ffb03a", emissive: "#ff9a1a", emissiveIntensity: 1.6 }),
    lampRed: std({ color: "#ff3020", emissive: "#ff2010", emissiveIntensity: 2.6 }),
    ground: new THREE.MeshLambertMaterial({ color: new THREE.Color(0.46, 0.46, 0.452), reflectivity: 0, combine: THREE.MixOperation }), // no IBL: sun + sky only, so shadows read
  };

  const g = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 14, 1),
    cylLow: new THREE.CylinderGeometry(1, 1, 1, 8, 1),
    side: corrugated(C_LEN - 0.32, C_H - 0.29, 0.278, 0.036),
    front: corrugated(C_W - 0.3, C_H - 0.29, 0.278, 0.036),
    roof: corrugated(C_LEN - 0.3, C_W - 0.16, 0.42, 0.016),
    tire: lathe([
      [0.31, -0.155], [0.43, -0.162], [0.475, -0.15], [0.495, -0.12], [TIRE_R, -0.08],
      [TIRE_R, 0.08], [0.495, 0.12], [0.475, 0.15], [0.43, 0.162], [0.31, 0.155],
    ], 64),
    rim: lathe([
      [0, 0.105], [0.08, 0.105], [0.095, 0.125], [0.16, 0.13], [0.19, 0.1], [0.255, 0.098], [0.29, 0.135], [0.312, 0.15], [0.312, 0.13],
    ], 40),
    hook: new THREE.TorusGeometry(0.2, 0.065, 14, 28, Math.PI * 1.45),
  };

  return {
    m,
    g,
    dispose() {
      Object.values(tex).forEach(t => t.dispose());
      Object.values(m).forEach(x => x.dispose());
      Object.values(g).forEach(x => x.dispose());
    },
  };
}
type Assets = ReturnType<typeof makeAssets>;
const AssetsContext = createContext<Assets | null>(null);
const useAssets = () => useContext(AssetsContext)!;

/* ------------------------------------------------------------------ primitives */

type Mat = keyof Assets["m"];

function Box({ p, s, m, r, shadow = true }: { p: V3; s: V3; m: Mat; r?: V3; shadow?: boolean }) {
  const a = useAssets();
  return <mesh position={p} scale={s} rotation={r} geometry={a.g.box} material={a.m[m]} castShadow={shadow} receiveShadow />;
}

function Cyl({ p, r, h, m, rot, low }: { p: V3; r: number; h: number; m: Mat; rot?: V3; low?: boolean }) {
  const a = useAssets();
  return <mesh position={p} scale={[r, h, r]} rotation={rot} geometry={low ? a.g.cylLow : a.g.cyl} material={a.m[m]} castShadow receiveShadow />;
}

/** One instanced mesh per material/profile; each Seg is a member between two points. */
function Members({ segs, m, square }: { segs: Seg[]; m: Mat; square?: boolean }) {
  const a = useAssets();
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const mat = new THREE.Matrix4();
    segs.forEach((s, i) => {
      const { pos, quat, scale } = segTransform(...s);
      mesh.setMatrixAt(i, mat.compose(pos, quat, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [segs]);
  return (
    <instancedMesh
      ref={ref}
      args={[square ? a.g.box : a.g.cylLow, a.m[m], segs.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
}

/* ------------------------------------------------------------------ tower crane */

function useMastSegs() {
  return useMemo(() => {
    const chords: Seg[] = [];
    const braces: Seg[] = [];
    const ladder: Seg[] = [];
    const h = MAST_W / 2;
    const c: [number, number][] = [[h, h], [-h, h], [-h, -h], [h, -h]];
    for (let s = 0; s < SECTIONS; s++) {
      const y0 = PAD_TOP + s * SECTION_H;
      const y1 = y0 + SECTION_H;
      const ym = (y0 + y1) / 2;
      for (const [x, z] of c) chords.push([x, y0, z, x, y1, z, 0.17]);
      for (let f = 0; f < 4; f++) {
        const [x1, z1] = c[f];
        const [x2, z2] = c[(f + 1) % 4];
        braces.push([x1, y0 + 0.08, z1, x2, y0 + 0.08, z2, 0.05]);
        // K-bracing: two diagonals meeting at mid-height of the neighbouring chord
        if ((s + f) % 2) {
          braces.push([x1, y0 + 0.1, z1, x2, ym, z2, 0.045], [x2, ym, z2, x1, y1 - 0.1, z1, 0.045]);
        } else {
          braces.push([x2, y0 + 0.1, z2, x1, ym, z1, 0.045], [x1, ym, z1, x2, y1 - 0.1, z2, 0.045]);
        }
      }
      // internal rest platform every fourth section
      if (s % 4 === 3) {
        for (let k = -2; k <= 2; k++) braces.push([-h + 0.1, y1 - 0.15, k * 0.36, h - 0.1, y1 - 0.15, k * 0.36, 0.03]);
      }
    }
    // access ladder inside the mast
    const lz = -h + 0.28;
    ladder.push([-0.22, PAD_TOP, lz, -0.22, MAST_TOP, lz, 0.025], [0.22, PAD_TOP, lz, 0.22, MAST_TOP, lz, 0.025]);
    for (let y = PAD_TOP + 0.3; y < MAST_TOP; y += 0.3) ladder.push([-0.22, y, lz, 0.22, y, lz, 0.014]);
    // safety hoops
    for (let y = PAD_TOP + 2.4; y < MAST_TOP - 0.5; y += 0.9) {
      for (let k = 0; k < 6; k++) {
        const a0 = (k / 6) * Math.PI, a1 = ((k + 1) / 6) * Math.PI;
        ladder.push([Math.cos(a0) * 0.36, y, lz + Math.sin(a0) * 0.6, Math.cos(a1) * 0.36, y, lz + Math.sin(a1) * 0.6, 0.012]);
      }
    }
    return { chords, braces, ladder };
  }, []);
}

function useJibSegs() {
  return useMemo(() => {
    const chords: Seg[] = [];
    const braces: Seg[] = [];
    const top = JIB_Y + JIB_H;
    for (let i = 0; i < JIB_PANELS; i++) {
      const x0 = JIB_START + i * JIB_PANEL;
      const x1 = x0 + JIB_PANEL;
      const xm = x0 + JIB_PANEL / 2;
      const last = i === JIB_PANELS - 1;
      chords.push([x0, JIB_Y, JIB_HALF, x1, JIB_Y, JIB_HALF, 0.16], [x0, JIB_Y, -JIB_HALF, x1, JIB_Y, -JIB_HALF, 0.16]);
      braces.push([x0, JIB_Y, -JIB_HALF, x0, JIB_Y, JIB_HALF, 0.05]);
      braces.push([x0, JIB_Y, -JIB_HALF, x1, JIB_Y, JIB_HALF, 0.035]);
      if (!last) {
        if (i < JIB_PANELS - 2) braces.push([xm, top, 0, xm + JIB_PANEL, top, 0, 0.09]);
        for (const z of [JIB_HALF, -JIB_HALF]) braces.push([x0, JIB_Y, z, xm, top, 0, 0.055], [xm, top, 0, x1, JIB_Y, z, 0.055]);
      } else {
        // tapered nose
        braces.push([xm - JIB_PANEL, top, 0, xm, top - 1.1, 0, 0.08]);
        for (const z of [JIB_HALF, -JIB_HALF]) braces.push([x0, JIB_Y, z, xm, top - 1.1, 0, 0.055], [xm, top - 1.1, 0, x1, JIB_Y, z, 0.055]);
      }
    }
    const end = JIB_START + JIB_PANELS * JIB_PANEL;
    braces.push([end, JIB_Y, -JIB_HALF, end, JIB_Y, JIB_HALF, 0.06]);
    // jib root posts on the turntable
    for (const z of [JIB_HALF, -JIB_HALF]) braces.push([JIB_START, MAST_TOP + 1.6, z * 1.2, JIB_START, JIB_Y, z, 0.09], [JIB_START, JIB_Y, z, JIB_START + 1.25, top, 0, 0.07]);

    // cat-head (A-frame) and tie bars
    const tie: Seg[] = [];
    for (const [x, z] of [[0.95, 0.95], [-0.95, 0.95], [-0.95, -0.95], [0.95, -0.95]]) chords.push([x, MAST_TOP + 1.6, z, x * 0.18, APEX_Y, z * 0.18, 0.15]);
    for (let k = 1; k < 5; k++) {
      const y = MAST_TOP + 1.6 + k * 2;
      const w = 0.95 - (0.95 - 0.17) * (k * 2 / (APEX_Y - MAST_TOP - 1.6));
      braces.push([w, y, w, -w, y, -w, 0.04], [-w, y, w, w, y, -w, 0.04], [w, y, w, w, y, -w, 0.04], [-w, y, w, -w, y, -w, 0.04]);
    }
    const topNode = (k: number) => JIB_START + JIB_PANEL / 2 + k * JIB_PANEL;
    tie.push([0.15, APEX_Y, 0, topNode(8), top, 0, 0.065], [0.15, APEX_Y - 0.3, 0, topNode(15), top, 0, 0.065]);
    for (const z of [1, -1]) tie.push([-0.15, APEX_Y, 0, -15.8, MAST_TOP + 2.05, z, 0.065]);
    return { chords, braces, tie };
  }, []);
}

function useCounterJibSegs() {
  return useMemo(() => {
    const beams: Seg[] = [];
    const rails: Seg[] = [];
    const y = MAST_TOP + 1.9;
    for (const z of [1, -1]) beams.push([-0.9, y, z, -18, y, z, 0.32]);
    for (let x = -1; x >= -18; x -= 2) beams.push([x, y, -1, x, y, 1, 0.16]);
    for (const z of [1.35, -1.35]) {
      for (let x = -1.5; x >= -13.5; x -= 2) rails.push([x, y + 0.15, z, x, y + 1.25, z, 0.03]);
      rails.push([-1.5, y + 1.25, z, -13.5, y + 1.25, z, 0.03], [-1.5, y + 0.7, z, -13.5, y + 0.7, z, 0.022]);
    }
    return { beams, rails };
  }, []);
}

function TowerCrane({ slewRef, trolleyRef }: { slewRef: React.RefObject<THREE.Group | null>; trolleyRef: React.RefObject<THREE.Group | null> }) {
  const mast = useMastSegs();
  const jib = useJibSegs();
  const cj = useCounterJibSegs();
  const cjY = MAST_TOP + 1.9;
  return (
    <group>
      {/* foundation */}
      <Box p={[0, PAD_TOP / 2, 0]} s={[7, PAD_TOP, 7]} m="concrete" />
      {[[1, 1], [-1, 1], [-1, -1], [1, 1 * -1]].map(([x, z], i) => (
        <group key={i}>
          <Box p={[x * 0.95, PAD_TOP + 0.35, z * 0.95]} s={[0.42, 0.7, 0.42]} m="steelDark" />
          <Box p={[x * 0.95, PAD_TOP + 0.03, z * 0.95]} s={[0.8, 0.06, 0.8]} m="steelDark" />
        </group>
      ))}
      <Members segs={mast.chords} m="crane" square />
      <Members segs={mast.braces} m="crane" />
      <Members segs={mast.ladder} m="galv" />

      <group ref={slewRef}>
        {/* slewing ring and turntable */}
        <Cyl p={[0, MAST_TOP + 0.25, 0]} r={1.25} h={0.5} m="steelDark" />
        <Box p={[0, MAST_TOP + 1.0, 0]} s={[2.7, 1.1, 2.7]} m="crane" />
        <Box p={[0, MAST_TOP + 1.58, 0]} s={[2.9, 0.08, 2.9]} m="grating" />
        {/* operator cab */}
        <group position={[1.2, MAST_TOP + 1.3, 2.05]}>
          <RoundedBox args={[1.9, 2.25, 1.55]} radius={0.08} smoothness={3} material={useAssets().m.crane} castShadow receiveShadow />
          <Box p={[0.96, 0.25, 0]} s={[0.02, 1.4, 1.3]} m="glass" />
          <Box p={[0.2, 0.25, 0.785]} s={[1.4, 1.4, 0.02]} m="glass" />
          <Box p={[0.2, 0.25, -0.785]} s={[1.4, 1.4, 0.02]} m="glass" />
          <Box p={[0.55, -1.15, 0]} s={[0.9, 0.04, 1.4]} m="glass" />
          <Box p={[0, 1.18, 0]} s={[2.05, 0.1, 1.7]} m="craneShade" />
          <Box p={[0, -1.1, -0.6]} s={[2.2, 0.06, 0.5]} m="grating" />
        </group>

        {/* jib, cat-head and tie bars */}
        <Members segs={jib.chords} m="crane" square />
        <Members segs={jib.braces} m="crane" />
        <Members segs={jib.tie} m="craneShade" />
        <Box p={[JIB_START + JIB_PANELS * JIB_PANEL + 0.25, JIB_Y + 0.2, 0]} s={[0.5, 0.5, 1.9]} m="crane" />
        <Box p={[JIB_START + JIB_PANELS * JIB_PANEL + 0.3, JIB_Y + 0.6, 0]} s={[0.14, 0.14, 0.14]} m="lampRed" shadow={false} />
        <Box p={[0, APEX_Y + 0.1, 0]} s={[0.6, 0.35, 0.6]} m="craneShade" />
        <Box p={[0, APEX_Y + 0.42, 0]} s={[0.16, 0.18, 0.16]} m="lampRed" shadow={false} />
        <Cyl p={[0, APEX_Y - 0.15, 0]} r={0.26} h={0.5} m="steelDark" rot={[Math.PI / 2, 0, 0]} />

        {/* counter-jib with walkway, railings, banner, winch and counterweights */}
        <Members segs={cj.beams} m="crane" square />
        <Members segs={cj.rails} m="crane" />
        <Box p={[-7.5, cjY + 0.17, 0]} s={[13, 0.03, 2.6]} m="grating" />
        <Box p={[-8.2, cjY + 0.92, 1.37]} s={[8.6, 0.8, 0.01]} m="banner" />
        <Box p={[-8.2, cjY + 0.92, -1.37]} s={[8.6, 0.8, 0.01]} m="banner" r={[0, Math.PI, 0]} />
        <Box p={[-9.2, cjY + 0.85, 0]} s={[1.9, 1.2, 1.5]} m="steelDark" />
        <Cyl p={[-8.0, cjY + 0.85, 0]} r={0.42} h={1.3} m="rope" rot={[Math.PI / 2, 0, 0]} />
        <Box p={[-5.6, cjY + 0.9, -0.6]} s={[1.0, 1.4, 0.6]} m="galv" />
        {[0, 1, 2, 3, 4].map(i => (
          <Box key={i} p={[-14.3 - i * 0.72, cjY - 1.2, 0]} s={[0.68, 2.6, 2.3]} m="counterweight" />
        ))}
        <Box p={[-15.8, cjY + 0.2, 0]} s={[4.2, 0.25, 2.5]} m="crane" />

        {/* trolley (Katze) */}
        <group ref={trolleyRef} position={[PICK_R, 0, 0]}>
          <Box p={[0, ROPE_TOP + 0.45, 0]} s={[2.3, 0.18, 2.0]} m="crane" />
          <Box p={[0, ROPE_TOP + 0.15, 0]} s={[1.6, 0.45, 0.9]} m="craneShade" />
          {[-0.85, 0.85].map(x =>
            [JIB_HALF, -JIB_HALF].map(z => (
              <group key={`${x}${z}`}>
                <Box p={[x, ROPE_TOP + 0.66, z]} s={[0.12, 0.3, 0.08]} m="crane" />
                <Cyl p={[x, JIB_Y + 0.12, z]} r={0.11} h={0.08} m="steelDark" rot={[Math.PI / 2, 0, 0]} />
              </group>
            )),
          )}
          {[-0.45, 0.45].map(x => (
            <Cyl key={x} p={[x, ROPE_TOP + 0.05, 0]} r={0.22} h={0.12} m="steelDark" rot={[Math.PI / 2, 0, 0]} />
          ))}
          <Box p={[0, ROPE_TOP + 0.5, 1.02]} s={[2.3, 0.4, 0.02]} m="hazard" />
          <Box p={[0, ROPE_TOP + 0.5, -1.02]} s={[2.3, 0.4, 0.02]} m="hazard" />
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ hook block and sling */

function HookAssembly({
  pivotRef, ropeRefs, blockRef, legRefs, anchorRef,
}: {
  pivotRef: React.RefObject<THREE.Group | null>;
  ropeRefs: React.RefObject<(THREE.Mesh | null)[]>;
  blockRef: React.RefObject<THREE.Group | null>;
  legRefs: React.RefObject<(THREE.Mesh | null)[]>;
  anchorRef: React.RefObject<THREE.Group | null>;
}) {
  const a = useAssets();
  const falls: V3[] = [[0.45, 0, 0.1], [0.45, 0, -0.1], [-0.45, 0, 0.1], [-0.45, 0, -0.1]];
  return (
    <group ref={pivotRef}>
      {falls.map((f, i) => (
        <mesh
          key={i}
          ref={el => { ropeRefs.current[i] = el; }}
          position={f}
          geometry={a.g.cylLow}
          material={a.m.rope}
          scale={[0.014, 1, 0.014]}
        />
      ))}
      <group ref={blockRef}>
        {[-0.45, 0.45].map(x => (
          <Cyl key={x} p={[x, -0.15, 0]} r={0.2} h={0.16} m="steelDark" rot={[Math.PI / 2, 0, 0]} />
        ))}
        <Box p={[0, -0.25, 0]} s={[1.25, 0.32, 0.3]} m="crane" />
        <Box p={[0, -0.62, 0]} s={[0.6, 0.55, 0.42]} m="crane" />
        <Box p={[0, -0.62, 0.215]} s={[0.6, 0.55, 0.01]} m="hazard" />
        <Box p={[0, -0.62, -0.215]} s={[0.6, 0.55, 0.01]} m="hazard" />
        <Cyl p={[0, -1.0, 0]} r={0.07} h={0.3} m="galv" />
        <mesh position={[0, -1.38, 0]} rotation={[0, Math.PI / 2, -0.35]} geometry={a.g.hook} material={a.m.galv} castShadow />
        <Box p={[0.12, -1.27, 0]} s={[0.03, 0.22, 0.03]} m="crane" r={[0, 0, -0.5]} />
      </group>
      {[0, 1, 2, 3].map(i => (
        <mesh key={i} ref={el => { legRefs.current[i] = el; }} geometry={a.g.cylLow} material={a.m.steelDark} castShadow />
      ))}
      <group ref={anchorRef} />
    </group>
  );
}

/* ------------------------------------------------------------------ container */

function OcdContainer({ groupRef }: { groupRef?: React.RefObject<THREE.Group | null> }) {
  const a = useAssets();
  const L = C_LEN, W = C_W, H = C_H;
  const posts: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  return (
    <group ref={groupRef}>
      {/* corrugated walls */}
      <mesh geometry={a.g.side} material={a.m.containerSide} position={[W / 2 - 0.012, 0.02, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
      <mesh geometry={a.g.side} material={a.m.containerSide} position={[-W / 2 + 0.012, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow receiveShadow />
      <mesh geometry={a.g.front} material={a.m.containerFlat} position={[0, 0.02, L / 2 - 0.012]} castShadow receiveShadow />
      <mesh geometry={a.g.roof} material={a.m.containerFlat} position={[0, H / 2 - 0.05, 0]} rotation={[-Math.PI / 2, Math.PI / 2, 0, "YXZ"]} castShadow receiveShadow />
      <Box p={[0, 0, 0]} s={[W - 0.12, H - 0.2, L - 0.12]} m="containerHole" shadow={false} />
      {/* door end */}
      <mesh position={[0, 0.02, -L / 2 + 0.02]} rotation={[0, Math.PI, 0]} material={a.m.containerDoor} receiveShadow>
        <planeGeometry args={[W - 0.3, H - 0.29]} />
      </mesh>
      {[-0.86, -0.36, 0.36, 0.86].map(x => (
        <group key={x}>
          <Cyl p={[x, 0.02, -L / 2 - 0.035]} r={0.021} h={H - 0.22} m="galv" />
          <Box p={[x, H / 2 - 0.16, -L / 2 - 0.03]} s={[0.07, 0.07, 0.05]} m="galv" />
          <Box p={[x, -H / 2 + 0.2, -L / 2 - 0.03]} s={[0.07, 0.07, 0.05]} m="galv" />
          <Box p={[x + 0.06, -0.15, -L / 2 - 0.06]} s={[0.16, 0.04, 0.03]} m="galv" r={[0, 0, Math.PI / 2.4]} />
        </group>
      ))}
      {[-1, 1].flatMap(sx => [-0.95, -0.32, 0.32, 0.95].map(y => (
        <Box key={`${sx}${y}`} p={[sx * (W / 2 - 0.19), y, -L / 2 - 0.02]} s={[0.12, 0.13, 0.04]} m="containerPaint" />
      )))}
      {/* frame: posts, rails, castings */}
      {posts.map(([sx, sz], i) => (
        <Box key={i} p={[sx * (W / 2 - 0.08), 0, sz * (L / 2 - 0.08)]} s={[0.16, H - 0.2, 0.16]} m="containerPaint" />
      ))}
      {[1, -1].map(sx => (
        <group key={sx}>
          <Box p={[sx * (W / 2 - 0.05), H / 2 - 0.06, 0]} s={[0.1, 0.12, L - 0.3]} m="containerPaint" />
          <Box p={[sx * (W / 2 - 0.06), -H / 2 + 0.08, 0]} s={[0.12, 0.16, L - 0.3]} m="containerPaint" />
          {[-1.03, 1.03].map(z => (
            <Box key={z} p={[sx * (W / 2 - 0.055), -H / 2 + 0.08, z]} s={[0.12, 0.11, 0.36]} m="containerHole" shadow={false} />
          ))}
        </group>
      ))}
      {[1, -1].map(sz => (
        <group key={sz}>
          <Box p={[0, H / 2 - 0.06, sz * (L / 2 - 0.05)]} s={[W - 0.3, 0.12, 0.1]} m="containerPaint" />
          <Box p={[0, -H / 2 + 0.1, sz * (L / 2 - 0.06)]} s={[W - 0.3, 0.2, 0.12]} m="containerPaint" />
        </group>
      ))}
      {posts.flatMap(([sx, sz]) => [1, -1].map(sy => (
        <group key={`${sx}${sz}${sy}`} position={[sx * (W / 2 - 0.089), sy * (H / 2 - 0.059), sz * (L / 2 - 0.081)]}>
          <Box p={[0, 0, 0]} s={[0.182, 0.122, 0.166]} m="containerPaint" />
          <Box p={[sx * 0.09, 0, 0]} s={[0.01, 0.05, 0.07]} m="containerHole" shadow={false} />
          <Box p={[0, 0, sz * 0.083]} s={[0.06, 0.05, 0.01]} m="containerHole" shadow={false} />
          {sy > 0 && <Box p={[0, 0.062, 0]} s={[0.1, 0.01, 0.06]} m="containerHole" shadow={false} />}
        </group>
      )))}
    </group>
  );
}

/* ------------------------------------------------------------------ truck */

function Wheel({ x, z, wheelRefs, dual }: { x: number; z: number; wheelRefs: React.RefObject<THREE.Group[]>; dual?: boolean }) {
  const a = useAssets();
  const out = Math.sign(z);
  const nuts = useMemo(() => Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2) * 0.13, Math.sin((i / 10) * Math.PI * 2) * 0.13] as const), []);
  return (
    <group
      position={[x, TIRE_R, z]}
      ref={el => { if (el && !wheelRefs.current.includes(el)) wheelRefs.current.push(el); }}
    >
      <group rotation={[0, out < 0 ? Math.PI : 0, 0]}>
        <mesh geometry={a.g.tire} material={a.m.rubber} castShadow receiveShadow />
        <mesh geometry={a.g.rim} material={dual ? a.m.brushed : a.m.alu} castShadow />
        <Cyl p={[0, 0, 0.12]} r={0.075} h={0.07} m="brushed" rot={[Math.PI / 2, 0, 0]} />
        {nuts.map(([nx, ny], i) => (
          <Cyl key={i} p={[nx, ny, 0.135]} r={0.018} h={0.04} m="galv" rot={[Math.PI / 2, 0, 0]} low />
        ))}
      </group>
    </group>
  );
}

function Truck({ groupRef, wheelRefs }: { groupRef: React.RefObject<THREE.Group | null>; wheelRefs: React.RefObject<THREE.Group[]> }) {
  const a = useAssets();
  const cabX = 4.55; // centre of the cab
  return (
    <group ref={groupRef}>
      {/* chassis */}
      {[0.44, -0.44].map(z => <Box key={z} p={[1.05, 0.98, z]} s={[8.9, 0.28, 0.09]} m="chassis" />)}
      {[-3.2, -1.7, 0.3, 1.9, 3.4, 5.4].map(x => <Box key={x} p={[x, 0.98, 0]} s={[0.12, 0.2, 0.88]} m="chassis" />)}
      {/* container deck with twistlocks and headboard */}
      {[1.12, -1.12].map(z => <Box key={z} p={[0, 1.37, z]} s={[6.15, 0.16, 0.14]} m="chassis" />)}
      {[0.4, -0.4].map(z => <Box key={z} p={[0, 1.24, z]} s={[6.15, 0.22, 0.12]} m="chassis" />)}
      {[-2.95, -2.0, -1.0, 0, 1.0, 2.0, 2.95].map(x => <Box key={x} p={[x, 1.37, 0]} s={[0.1, 0.15, 2.36]} m="chassis" />)}
      {[-2.97, 2.97].flatMap(x => [1.12, -1.12].map(z => (
        <group key={`${x}${z}`}>
          <Box p={[x, 1.48, z]} s={[0.18, 0.08, 0.16]} m="brushed" />
          <Box p={[x, 1.53, z]} s={[0.06, 0.05, 0.08]} m="galv" />
        </group>
      )))}
      <group position={[3.25, 0, 0]}>
        {[1.15, -1.15, 0.38, -0.38].map(z => <Box key={z} p={[0, 2.3, z]} s={[0.1, 1.7, 0.1]} m="chassis" />)}
        {[1.6, 2.3, 3.1].map(y => <Box key={y} p={[0, y, 0]} s={[0.1, 0.08, 2.4]} m="chassis" />)}
      </group>

      {/* cab */}
      <RoundedBox args={[2.35, 2.65, 2.5]} radius={0.14} smoothness={5} position={[cabX, 2.47, 0]} material={a.m.paint} castShadow receiveShadow />
      <RoundedBox args={[1.9, 0.42, 2.3]} radius={0.12} smoothness={4} position={[cabX - 0.1, 3.95, 0]} material={a.m.paint} castShadow receiveShadow />
      <RoundedBox args={[0.05, 0.92, 2.2]} radius={0.03} smoothness={2} position={[cabX + 1.18, 2.92, 0]} material={a.m.glass} />
      <Box p={[cabX + 1.24, 3.52, 0]} s={[0.22, 0.08, 2.3]} m="blackGloss" />
      {/* cab corner deflectors, belt line and marker lamps */}
      {[1.19, -1.19].map(z => (
        <group key={`d${z}`}>
          <RoundedBox args={[0.12, 1.55, 0.14]} radius={0.04} smoothness={2} position={[cabX + 1.14, 2.75, z]} material={a.m.blackGloss} castShadow />
          <Box p={[cabX, 2.3, z * 1.052]} s={[2.2, 0.04, 0.02]} m="blackPlastic" shadow={false} />
        </group>
      ))}
      {[-0.75, -0.25, 0.25, 0.75].map(z => <Box key={`m${z}`} p={[cabX + 0.9, 4.18, z]} s={[0.06, 0.05, 0.14]} m="lampAmber" shadow={false} />)}
      <Box p={[cabX - 1.18, 2.47, 0]} s={[0.02, 2.4, 2.2]} m="blackPlastic" />
      {[1.252, -1.252].map(z => (
        <group key={z}>
          <RoundedBox args={[0.95, 0.82, 0.02]} radius={0.01} smoothness={2} position={[cabX + 0.55, 2.92, z]} material={a.m.glass} />
          <Box p={[cabX - 0.05, 2.25, z]} s={[0.012, 2.1, 0.012]} m="blackPlastic" shadow={false} />
          <Box p={[cabX + 0.55, 2.1, z * 1.004]} s={[0.25, 0.04, 0.03]} m="blackPlastic" shadow={false} />
          <mesh position={[cabX + 0.32, 1.78, z * 1.003]} rotation={[0, z < 0 ? Math.PI : 0, 0]} material={a.m.doorBadge}>
            <planeGeometry args={[1.5, 0.375]} />
          </mesh>
          {/* mirror */}
          <Cyl p={[cabX + 1.2, 3.0, z * 1.1]} r={0.02} h={0.38} m="blackPlastic" rot={[Math.PI / 2, 0, 0]} />
          <RoundedBox args={[0.1, 0.55, 0.2]} radius={0.04} smoothness={2} position={[cabX + 1.25, 2.75, z * 1.2]} material={a.m.blackGloss} castShadow />
          {/* steps */}
          <Box p={[cabX + 0.55, 0.62, z * 0.97]} s={[0.55, 0.04, 0.22]} m="brushed" />
          <Box p={[cabX + 0.55, 0.92, z * 0.97]} s={[0.55, 0.04, 0.22]} m="brushed" />
          {/* front wheel arch */}
          <mesh position={[4.4, TIRE_R, z * 0.83]} rotation={[Math.PI / 2, 0, 0]} scale={[0.62, 0.42, 0.62]} material={a.m.blackPlastic} castShadow>
            <cylinderGeometry args={[1, 1, 1, 24, 1, true, Math.PI / 2, Math.PI]} />
          </mesh>
        </group>
      ))}
      {/* front: grille, lamps, bumper */}
      <group position={[cabX + 1.18, 0, 0]}>
        <Box p={[0.02, 1.8, 0]} s={[0.03, 0.85, 1.8]} m="blackGloss" />
        {[1.48, 1.62, 1.76, 1.9, 2.04].map(y => <Box key={y} p={[0.04, y, 0]} s={[0.02, 0.035, 1.7]} m="steelDark" shadow={false} />)}
        <mesh position={[0.045, 2.15, 0]} rotation={[0, Math.PI / 2, 0]} material={a.m.grilleBadge}>
          <planeGeometry args={[1.5, 0.19]} />
        </mesh>
        {[0.92, -0.92].map(z => (
          <group key={z}>
            <RoundedBox args={[0.08, 0.2, 0.42]} radius={0.03} smoothness={2} position={[0.02, 1.42, z]} material={a.m.glass} />
            <Box p={[0.03, 1.42, z]} s={[0.04, 0.12, 0.3]} m="lampWhite" shadow={false} />
          </group>
        ))}
        <RoundedBox args={[0.32, 0.42, 2.48]} radius={0.06} smoothness={3} position={[0.12, 0.86, 0]} material={a.m.blackPlastic} castShadow receiveShadow />
        {[0.8, -0.8].map(z => <Box key={z} p={[0.29, 0.82, z]} s={[0.02, 0.08, 0.22]} m="lampWhite" shadow={false} />)}
      </group>

      {/* tanks, guards, rear */}
      <Cyl p={[2.35, 0.78, 0.86]} r={0.3} h={1.2} m="alu" rot={[0, 0, Math.PI / 2]} />
      <Box p={[2.35, 0.8, -0.85]} s={[0.9, 0.55, 0.55]} m="chassis" />
      <Cyl p={[0.9, 0.78, -0.8]} r={0.15} h={0.9} m="galv" rot={[0, 0, Math.PI / 2]} />
      {[1.22, -1.22].flatMap(z => [0.52, 0.8].map(y => (
        <Box key={`${z}${y}`} p={[0.75, y, z]} s={[2.5, 0.07, 0.03]} m="brushed" />
      )))}
      {[1, -1].map(s => (
        <group key={s}>
          <Box p={[-1.67, 1.15, s * 0.95]} s={[2.75, 0.05, 0.6]} m="blackPlastic" />
          <Box p={[-3.0, 0.62, s * 0.95]} s={[0.02, 0.9, 0.6]} m="blackPlastic" />
          <Box p={[-3.38, 1.08, s * 1.0]} s={[0.06, 0.14, 0.4]} m="lampRed" shadow={false} />
        </group>
      ))}
      <Box p={[-3.4, 0.55, 0]} s={[0.12, 0.12, 2.2]} m="galv" />
      {[0.8, -0.8].map(z => <Box key={z} p={[-3.4, 0.82, z]} s={[0.08, 0.5, 0.08]} m="galv" />)}

      {/* axles and wheels */}
      <Wheel x={4.4} z={1.04} wheelRefs={wheelRefs} />
      <Wheel x={4.4} z={-1.04} wheelRefs={wheelRefs} />
      {[-0.95, -2.3].flatMap(x => [1.1, 0.77, -0.77, -1.1].map(z => (
        <Wheel key={`${x}${z}`} x={x} z={z} wheelRefs={wheelRefs} dual />
      )))}
      {[4.4, -0.95, -2.3].map(x => <Cyl key={x} p={[x, TIRE_R, 0]} r={0.07} h={1.9} m="chassis" rot={[Math.PI / 2, 0, 0]} />)}
    </group>
  );
}

/* ------------------------------------------------------------------ studio */

const BG = new THREE.Color(1.1, 1.09, 1.06);

function Studio({ narrow }: { narrow: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const { scene } = useThree();
  useLayoutEffect(() => {
    const l = light.current!;
    l.target.position.set(10, 0, -4);
    scene.add(l.target);
    l.shadow.camera.updateProjectionMatrix(); // R3F sets left/right/top/bottom but never refreshes the projection
    return () => { scene.remove(l.target); };
  }, [scene]);
  const size = 2048;
  return (
    <>
      <primitive attach="background" object={BG} />
      <fog attach="fog" args={[BG, 140, 620]} />
      <hemisphereLight args={["#ffffff", "#cfccc6", 0.4]} />
      <directionalLight
        ref={light}
        position={[72, 110, 58]}
        intensity={2.6}
        color="#fffaf3"
        castShadow
        shadow-mapSize={[size, size]}
        shadow-camera-left={-78}
        shadow-camera-right={78}
        shadow-camera-top={78}
        shadow-camera-bottom={-78}
        shadow-camera-near={20}
        shadow-camera-far={360}
        shadow-bias={-0.00015}
        shadow-normalBias={0.035}
        shadow-radius={4}
      />
      <Environment resolution={256} frames={1} environmentIntensity={0.6}>
        <color attach="background" args={["#c9c9c6"]} />
        <Lightformer form="rect" intensity={4} position={[0, 40, 0]} rotation-x={Math.PI / 2} scale={[70, 70, 1]} />
        <Lightformer form="rect" intensity={2.6} position={[-55, 12, 10]} rotation-y={Math.PI / 2} scale={[90, 14, 1]} />
        <Lightformer form="rect" intensity={1.8} position={[55, 8, -20]} rotation-y={-Math.PI / 2} scale={[90, 9, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[0, 6, 65]} rotation-y={Math.PI} scale={[90, 7, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[0, 6, -65]} scale={[90, 7, 1]} />
        <mesh position-y={-6} rotation-x={-Math.PI / 2} scale={400}>
          <planeGeometry />
          <meshBasicMaterial color="#ecece9" />
        </mesh>
      </Environment>
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={useAssets().m.ground}>
        <circleGeometry args={[900, 64]} />
      </mesh>
      {/* timber dunnage at the pick position */}
      {[-2.1, 2.1].map(z => <Box key={z} p={[PICK_R, GROUND_BOTTOM / 2, z]} s={[3.2, GROUND_BOTTOM, 0.18]} m="wood" />)}
    </>
  );
}

/* ------------------------------------------------------------------ camera shots */

type Ctx = { slew: number; radius: number; T: THREE.Vector3; C: THREE.Vector3; truck: THREE.Vector3; truckD: number };
type Pose = { pos: THREE.Vector3; target: THREE.Vector3 };
type Shot = { from: number; to: number; at: (u: number, c: Ctx, out: Pose) => void };

const DROP = rotY(DROP_R, 0, 0, SLEW_END);
const tmp = new THREE.Vector3();

const SHOTS: Shot[] = [
  { // straight-down aerial, orbiting down toward the container
    from: 0, to: 0.12,
    at: (u, _c, o) => {
      const e = smooth(u);
      o.target.set(lerp(16, 27, e), lerp(0, 1.4, e), lerp(-2, 0, e));
      const az = lerp(0.55, 1.15, e);
      const horiz = lerp(7, 40, e);
      o.pos.set(o.target.x + Math.sin(az) * horiz, lerp(150, 46, e), o.target.z + Math.cos(az) * horiz);
    },
  },
  { // slinging and the lift: low, looking past the container toward the mast
    from: 0.2, to: 0.3,
    at: (u, c, o) => {
      o.target.copy(c.C).add(tmp.set(0, 0.8, 0));
      o.pos.set(c.C.x + lerp(15, 13, u), lerp(2.6, 6.5, u), c.C.z - lerp(10, 12.5, u));
    },
  },
  { // ride with the Katze: above the jib, looking down the ropes at the load
    from: 0.39, to: 0.56,
    at: (u, c, o) => {
      rotY(c.radius - lerp(40, 36, u), ROPE_TOP + lerp(13, 10, u), lerp(42, 38, u), c.slew, o.pos);
      o.target.lerpVectors(c.T, c.C, 0.5);
    },
  },
  { // go down with the container onto the truck
    from: 0.64, to: 0.77,
    at: (u, c, o) => {
      rotY(lerp(11, 9.5, u), lerp(2.8, 1.1, u), lerp(-9, -7.5, u), c.slew, o.pos).add(c.C);
      o.target.copy(c.C).add(tmp.set(0, -0.4, 0));
    },
  },
  { // landed: the truck side-on
    from: 0.83, to: 0.87,
    at: (u, c, o) => {
      o.target.copy(DROP).add(rotY(0, 1.9, lerp(1.2, 1.6, u), SLEW_END, tmp));
      o.pos.copy(DROP).add(rotY(lerp(16, 15, u), lerp(1.9, 1.5, u), lerp(4, 5, u), SLEW_END, tmp));
    },
  },
  { // dispatch: track alongside as it pulls away
    from: 0.93, to: 1,
    at: (u, c, o) => {
      o.target.copy(c.truck).add(rotY(0, 1.7, 1.8, SLEW_END, tmp));
      o.pos.copy(DROP).add(rotY(lerp(15, 11, u), lerp(1.5, 0.95, u), 5 + c.truckD * 0.55, SLEW_END, tmp));
    },
  },
];

const poseA: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
const poseB: Pose = { pos: new THREE.Vector3(), target: new THREE.Vector3() };

function cameraAt(p: number, c: Ctx, out: Pose) {
  for (let i = 0; i < SHOTS.length; i++) {
    const s = SHOTS[i];
    if (p <= s.to || i === SHOTS.length - 1) {
      if (p >= s.from || i === 0) {
        s.at(clamp01((p - s.from) / (s.to - s.from)), c, out);
        return;
      }
      const prev = SHOTS[i - 1];
      prev.at(1, c, poseA);
      s.at(0, c, poseB);
      const t = smooth((p - prev.to) / (s.from - prev.to));
      out.pos.lerpVectors(poseA.pos, poseB.pos, t);
      out.target.lerpVectors(poseA.target, poseB.target, t);
      return;
    }
  }
}

/* ------------------------------------------------------------------ rig */

function Rig({
  progress, onReady, narrow, refs,
}: {
  progress: MotionValue<number>;
  onReady: () => void;
  narrow: boolean;
  refs: SceneRefs;
}) {
  const { camera } = useThree();
  const sim = useRef({ sp: progress.get(), frames: 0, prevT: new THREE.Vector3(), prevV: new THREE.Vector3(), acc: new THREE.Vector3(), a: 0, b: 0, va: 0, vb: 0, init: false });
  const pose = useMemo<Pose>(() => ({ pos: new THREE.Vector3(), target: new THREE.Vector3() }), []);
  // the physical camera: follows the shot pose like a heavy rig, never jumps
  const cam = useMemo(() => ({ pos: new THREE.Vector3(), target: new THREE.Vector3(), init: false }), []);
  const v = useMemo(() => ({ T: new THREE.Vector3(), C: new THREE.Vector3(), truck: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), la: new THREE.Vector3(), lb: new THREE.Vector3() }), []);
  const ready = useRef(false);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 20);
    const k = sim.current;
    k.sp += (progress.get() - k.sp) * (1 - Math.exp(-dt * 6));
    const p = k.sp;
    const s = stateAt(p);

    refs.slew.current!.rotation.y = s.slew;
    refs.trolley.current!.position.x = s.radius;

    // trolley sheave position in world space, and its acceleration for the pendulum
    rotY(s.radius, ROPE_TOP, 0, s.slew, v.T);
    if (!k.init) { k.prevT.copy(v.T); k.init = true; }
    v.vel.subVectors(v.T, k.prevT).divideScalar(Math.max(dt, 1e-3));
    const rawAcc = tmp.subVectors(v.vel, k.prevV).divideScalar(Math.max(dt, 1e-3));
    k.acc.lerp(rawAcc, 0.25);
    k.prevT.copy(v.T);
    k.prevV.copy(v.vel);

    const ropeLen = ROPE_TOP - (s.hookY + HOOK_DROP);
    const L = s.loaded ? ROPE_TOP - (s.containerBottom + C_H / 2) : ropeLen + 0.8;
    const w0 = Math.sqrt(9.81 / Math.max(L, 2));
    const zeta = 0.07;
    const ax = THREE.MathUtils.clamp(k.acc.x, -6, 6);
    const az = THREE.MathUtils.clamp(k.acc.z, -6, 6);
    k.vb += (-ax / L - w0 * w0 * k.b - 2 * zeta * w0 * k.vb) * dt;
    k.va += (az / L - w0 * w0 * k.a - 2 * zeta * w0 * k.va) * dt;
    k.b = THREE.MathUtils.clamp(k.b + k.vb * dt, -0.12, 0.12);
    k.a = THREE.MathUtils.clamp(k.a + k.va * dt, -0.12, 0.12);
    if (s.free < 0.01) { k.a *= 0.9; k.b *= 0.9; k.va *= 0.9; k.vb *= 0.9; }

    const pivot = refs.pivot.current!;
    pivot.position.copy(v.T);
    pivot.rotation.set(k.a * s.free, s.slew, k.b * s.free, "XZY");

    refs.ropes.current.forEach(r => {
      if (!r) return;
      r.position.y = -ropeLen / 2;
      r.scale.y = ropeLen;
    });
    refs.block.current!.position.y = -ropeLen;

    const slingY = -ropeLen - HOOK_DROP;
    v.la.set(0, slingY, 0);
    refs.legs.current.forEach((leg, i) => {
      if (!leg) return;
      const sx = i % 2 ? 1 : -1;
      const sz = i < 2 ? 1 : -1;
      if (s.attached) v.lb.set(sx * (C_W / 2 - 0.09), slingY - SLING, sz * (C_LEN / 2 - 0.09));
      else v.lb.set(sx * 0.22, slingY - 2.4, sz * 0.16);
      placeSeg(leg, v.la, v.lb, 0.022);
    });
    refs.anchor.current!.position.set(0, slingY - SLING - C_H / 2, 0);

    // truck
    const forward = rotY(0, 0, 1, SLEW_END, tmp);
    v.truck.copy(DROP).addScaledVector(forward, s.truckD);
    const truck = refs.truck.current!;
    truck.position.copy(v.truck);
    truck.rotation.y = SLEW_END - Math.PI / 2;
    refs.wheels.current.forEach(w => { w.rotation.z = -s.truckD / TIRE_R; });

    // container: on the dunnage, on the hook, or on the truck
    const box = refs.container.current!;
    if (s.loaded) {
      pivot.updateMatrixWorld(true);
      refs.anchor.current!.getWorldPosition(box.position);
      refs.anchor.current!.getWorldQuaternion(box.quaternion);
    } else if (p < 0.5) {
      box.position.set(PICK_R, GROUND_BOTTOM + C_H / 2, 0);
      box.rotation.set(0, 0, 0);
    } else {
      box.position.copy(v.truck).setY(DECK_TOP + C_H / 2);
      box.rotation.set(0, SLEW_END, 0);
    }
    v.C.copy(box.position);

    cameraAt(p, { slew: s.slew, radius: s.radius, T: v.T, C: v.C, truck: v.truck, truckD: s.truckD }, pose);
    if (narrow) pose.pos.sub(pose.target).multiplyScalar(1.35).add(pose.target);
    if (!cam.init) { cam.pos.copy(pose.pos); cam.target.copy(pose.target); cam.init = true; }
    const follow = 1 - Math.exp(-dt * 2.4);
    cam.pos.lerp(pose.pos, follow);
    cam.target.lerp(pose.target, 1 - Math.exp(-dt * 3));
    const t = state.clock.elapsedTime;
    camera.position.copy(cam.pos).add(tmp.set(Math.sin(t * 0.31) * 0.04, Math.sin(t * 0.23) * 0.03, Math.cos(t * 0.27) * 0.04));
    camera.lookAt(cam.target);

    if (!ready.current && ++k.frames > 2) {
      ready.current = true;
      onReady();
    }
  });
  return null;
}

type SceneRefs = {
  slew: React.RefObject<THREE.Group | null>;
  trolley: React.RefObject<THREE.Group | null>;
  pivot: React.RefObject<THREE.Group | null>;
  ropes: React.RefObject<(THREE.Mesh | null)[]>;
  block: React.RefObject<THREE.Group | null>;
  legs: React.RefObject<(THREE.Mesh | null)[]>;
  anchor: React.RefObject<THREE.Group | null>;
  container: React.RefObject<THREE.Group | null>;
  truck: React.RefObject<THREE.Group | null>;
  wheels: React.RefObject<THREE.Group[]>;
};

function World({ progress, onReady, narrow }: { progress: MotionValue<number>; onReady: () => void; narrow: boolean }) {
  const assets = useMemo(makeAssets, []);
  useEffect(() => () => assets.dispose(), [assets]);
  const refs: SceneRefs = {
    slew: useRef<THREE.Group>(null),
    trolley: useRef<THREE.Group>(null),
    pivot: useRef<THREE.Group>(null),
    ropes: useRef<(THREE.Mesh | null)[]>([]),
    block: useRef<THREE.Group>(null),
    legs: useRef<(THREE.Mesh | null)[]>([]),
    anchor: useRef<THREE.Group>(null),
    container: useRef<THREE.Group>(null),
    truck: useRef<THREE.Group>(null),
    wheels: useRef<THREE.Group[]>([]),
  };
  const chroma = useMemo(() => new THREE.Vector2(0.00022, 0.00022), []);

  return (
    <AssetsContext.Provider value={assets}>
      <Studio narrow={narrow} />
      <TowerCrane slewRef={refs.slew} trolleyRef={refs.trolley} />
      <HookAssembly pivotRef={refs.pivot} ropeRefs={refs.ropes} blockRef={refs.block} legRefs={refs.legs} anchorRef={refs.anchor} />
      <OcdContainer groupRef={refs.container} />
      <Truck groupRef={refs.truck} wheelRefs={refs.wheels} />
      <Rig progress={progress} onReady={onReady} narrow={narrow} refs={refs} />
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={1.6} distanceFalloff={0.8} intensity={3.2} halfRes />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        <BrightnessContrast brightness={0} contrast={0.1} />
        <ChromaticAberration offset={chroma} radialModulation modulationOffset={0.35} />
        <Vignette offset={0.32} darkness={0.22} />
        <SMAA />
      </EffectComposer>
    </AssetsContext.Provider>
  );
}

export default function PortScene({ progress, active, onReady }: { progress: MotionValue<number>; active: boolean; onReady: () => void }) {
  const narrow = typeof window !== "undefined" && window.innerWidth < 760;
  return (
    <Canvas
      shadows="percentage"
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.5]}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      camera={{ fov: narrow ? 48 : 34, near: 0.1, far: 1600, position: [20, 150, 8] }}
    >
      <World progress={progress} onReady={onReady} narrow={narrow} />
    </Canvas>
  );
}
