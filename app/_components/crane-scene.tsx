"use client";

import { useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  type MotionValue
} from "motion/react";

/* Scene geometry (SVG user units, viewBox 1440 × 820). */
const GROUND = 700;
const C_W = 360; // container length (20 ft ISO, side view)
const C_H = 154; // container height — keeps the real 2.34 : 1 ratio
const REST_TOP = GROUND - C_H * 2; // OCD container starts on top of a one-high stack
const SPREADER_H = 18;
const ROPE_TOP = 214;
const PX_PER_M = C_H / 2.59;
const TROLLEY_START = 450;
const TROLLEY_END = 980;

const SHIP_HEIGHTS = [3, 4, 4, 3, 5, 4, 3, 4, 5, 5, 4, 3, 4, 4, 5, 3, 4, 3, 5, 4, 4, 3, 2, 3, 4, 3, 4, 2, 3, 3];
const MUTED = ["#3a2f45", "#2c3442", "#43302f", "#2f3a35", "#3d3a44", "#4a3a2a", "#34303f"];

const ease = [0.22, 1, 0.36, 1] as const;

// On phones the scene is cropped (see .crane-illustration at max-width 640px), so a camera pan follows the load.
const NARROW_QUERY = "(max-width: 640px)";
const subscribeNarrow = (onChange: () => void) => {
  const mq = window.matchMedia(NARROW_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const useNarrow = () =>
  useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches, () => false);

function Wheel({ cx, cy, r, spin }: { cx: number; cy: number; r: number; spin: MotionValue<number> }) {
  const lugs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return <circle key={i} cx={Math.cos(a) * r * 0.36} cy={Math.sin(a) * r * 0.36} r={r * 0.045} fill="#d6d0dc" opacity=".75" />;
  });
  const slots = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * 360;
    return <ellipse key={i} cx="0" cy={-r * 0.5} rx={r * 0.07} ry={r * 0.09} fill="#121116" transform={`rotate(${a})`} />;
  });
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle r={r} fill="#08080b" />
      <motion.g style={{ rotate: spin, transformBox: "fill-box", transformOrigin: "50% 50%" }}>
        <circle r={r - 2.5} fill="none" stroke="#1c1b21" strokeWidth="4" strokeDasharray="4 3.2" />
        <circle r={r * 0.62} fill="url(#rim)" stroke="#a49dab" strokeOpacity=".55" strokeWidth="1.5" />
        {slots}
        {lugs}
      </motion.g>
      <circle r={r * 0.8} fill="none" stroke="#25232b" strokeWidth="1.5" />
      <circle r={r * 0.17} fill="#3b3842" stroke="#c8c1cf" strokeOpacity=".5" />
    </g>
  );
}

function ContainerBody({ paint, code, type, children }: {
  paint: string;
  code: string;
  type: string;
  children?: ReactNode;
}) {
  const half = C_W / 2;
  return (
    <g>
      <rect x={-half} y="0" width={C_W} height={C_H} fill={`url(#${paint})`} />
      <rect x={-half} y="0" width={C_W} height={C_H} fill="url(#ribs)" />
      <rect x={-half} y="0" width={C_W} height={C_H} fill="url(#containerShade)" />
      {/* rust and grime running down from the top rail */}
      <g opacity=".5">
        <rect x={-half + 52} y="9" width="3" height="46" fill="url(#streak)" />
        <rect x={-half + 141} y="9" width="2" height="30" fill="url(#streak)" />
        <rect x={half - 96} y="9" width="3" height="58" fill="url(#streak)" />
        <rect x={half - 40} y="9" width="2" height="24" fill="url(#streak)" />
      </g>
      {/* top and bottom side rails */}
      <rect x={-half} y="0" width={C_W} height="9" fill="#000" opacity=".3" />
      <path d={`M${-half} 0.75 H${half}`} stroke="#ffd2a1" strokeOpacity=".32" strokeWidth="1.5" />
      <rect x={-half} y={C_H - 10} width={C_W} height="10" fill="#000" opacity=".42" />
      {/* corner posts */}
      <rect x={-half} y="0" width="12" height={C_H} fill="#000" opacity=".3" />
      <rect x={half - 12} y="0" width="12" height={C_H} fill="#000" opacity=".3" />
      <path d={`M${-half + 12.5} 9 V${C_H - 10} M${half - 12.5} 9 V${C_H - 10}`} stroke="#fff" strokeOpacity=".09" />
      {/* corner castings */}
      <g fill="#17141c" stroke="#8c7fa0" strokeOpacity=".55">
        <rect x={-half} y="-1" width="14" height="11" />
        <rect x={half - 14} y="-1" width="14" height="11" />
        <rect x={-half} y={C_H - 10} width="14" height="11" />
        <rect x={half - 14} y={C_H - 10} width="14" height="11" />
      </g>
      <g fill="#050407">
        <ellipse cx={-half + 7} cy="4.5" rx="3.2" ry="2" />
        <ellipse cx={half - 7} cy="4.5" rx="3.2" ry="2" />
        <ellipse cx={-half + 7} cy={C_H - 4.5} rx="3.2" ry="2" />
        <ellipse cx={half - 7} cy={C_H - 4.5} rx="3.2" ry="2" />
      </g>
      {/* ISO owner code and size/type code */}
      <g className="svg-mono" fill="#efe7f6">
        <text x={-half + 22} y="29" fontSize="11" letterSpacing="1.2" opacity=".85">{code}</text>
        <text x={-half + 22} y="42" fontSize="8.5" letterSpacing="1.4" opacity=".55">{type}</text>
      </g>
      {children}
    </g>
  );
}

function Spreader({ greenOpacity, amberOpacity }: {
  greenOpacity: MotionValue<number>;
  amberOpacity: MotionValue<number>;
}) {
  const half = C_W / 2;
  return (
    <g>
      {/* headblock with rope sheaves */}
      <path d="M-54 -16 H54 L48 0 H-48Z" fill="url(#steelLight)" stroke="#c9c0d0" strokeOpacity=".5" />
      <g fill="#19171e" stroke="#bdb5c4" strokeOpacity=".6">
        <circle cx="-39" cy="-9" r="4.5" /><circle cx="39" cy="-9" r="4.5" />
      </g>
      {/* telescopic spreader beam */}
      <rect x={-half - 6} y="0" width={C_W + 12} height="13" rx="1.5" fill="url(#spreaderPaint)" stroke="#f4cf7a" strokeOpacity=".35" />
      <path d={`M${-half + 30} 6.5 H${half - 30}`} stroke="#3c2c0c" strokeOpacity=".5" strokeWidth="2" />
      <rect x={-half - 10} y="-3" width="18" height="19" rx="1.5" fill="#9c7420" stroke="#f0c86e" strokeOpacity=".3" />
      <rect x={half - 8} y="-3" width="18" height="19" rx="1.5" fill="#9c7420" stroke="#f0c86e" strokeOpacity=".3" />
      {/* twistlocks */}
      <g fill="#cfc8d6">
        <rect x={-half + 4} y="13" width="6" height="5" rx="1" />
        <rect x={half - 10} y="13" width="6" height="5" rx="1" />
      </g>
      {/* twistlock status lamps: green = locked, amber = released */}
      <motion.g style={{ opacity: greenOpacity }}>
        <circle cx="-22" cy="-21" r="2.6" fill="#62f3a0" />
        <circle cx="-22" cy="-21" r="9" fill="#62f3a0" opacity=".25" filter="url(#lampBlur)" />
      </motion.g>
      <motion.g style={{ opacity: amberOpacity }}>
        <circle cx="-22" cy="-21" r="2.6" fill="#ffb648" />
        <circle cx="-22" cy="-21" r="9" fill="#ffb648" opacity=".3" filter="url(#lampBlur)" />
      </motion.g>
      <rect x="-27" y="-24" width="10" height="5" rx="1.5" fill="none" stroke="#5e5866" />
      {/* rotating amber beacon */}
      <g className="beacon">
        <rect x="16" y="-24" width="8" height="8" rx="2" fill="#ffad3b" />
        <circle cx="20" cy="-20" r="16" fill="#ffad3b" opacity=".35" filter="url(#lampBlur)" />
      </g>
    </g>
  );
}

function QuayCrane({ x, scale, delay }: { x: number; scale: number; delay: string }) {
  return (
    <g transform={`translate(${x} 562) scale(${scale})`}>
      <g fill="none" stroke="#2a2434" strokeLinejoin="round">
        <path d="M0 0 L8 -170 M74 0 L66 -170" strokeWidth="6" />
        <path d="M4 -58 L70 -118 M70 -58 L4 -118" strokeWidth="2" />
        <path d="M-6 -170 H86" strokeWidth="9" />
        <path d="M-250 -192 H140" strokeWidth="8" />
        <path d="M12 -170 L37 -286 L62 -170" strokeWidth="5" />
        <path d="M37 -286 L-250 -192 M37 -286 L-130 -192 M37 -286 L140 -192" strokeWidth="1.6" />
      </g>
      <rect x="74" y="-210" width="54" height="18" fill="#211c29" />
      <rect x="-150" y="-199" width="24" height="12" fill="#26212e" />
      <g className="aviation" style={{ animationDelay: delay }}>
        <circle cx="37" cy="-290" r="3" fill="#ff4b4b" />
        <circle cx="37" cy="-290" r="11" fill="#ff4b4b" opacity=".35" filter="url(#lampBlur)" />
        <circle cx="-250" cy="-196" r="2.4" fill="#ff4b4b" />
      </g>
    </g>
  );
}

function MastLight({ x }: { x: number }) {
  return (
    <g>
      <rect x={x - 2.5} y="300" width="5" height="322" fill="#211d27" />
      <rect x={x - 22} y="292" width="44" height="9" rx="2" fill="#2b2631" />
      <g fill="#ffe2b8">
        <rect x={x - 19} y="300" width="8" height="4" rx="1" />
        <rect x={x - 4} y="300" width="8" height="4" rx="1" />
        <rect x={x + 11} y="300" width="8" height="4" rx="1" />
      </g>
      <ellipse cx={x} cy="304" rx="46" ry="16" fill="#ffc78a" opacity=".42" filter="url(#lampBlur)" />
    </g>
  );
}

export function CraneScene() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // Scroll is the timeline: hoist off the stack, traverse, lower onto the chassis, release, dispatch.
  const trolleyX = useSpring(
    useTransform(p, [0, 0.2, 0.48, 1], [TROLLEY_START, TROLLEY_START, TROLLEY_END, TROLLEY_END]),
    { stiffness: 70, damping: 22, mass: 0.9 }
  );
  const loadY = useSpring(
    useTransform(p, [0, 0.06, 0.2, 0.52, 0.72, 1], [0, 0, -130, -130, 54, 54]),
    { stiffness: 70, damping: 22, mass: 0.9 }
  );
  const spreaderLift = useSpring(
    useTransform(p, [0, 0.06, 0.2, 0.52, 0.72, 0.84, 0.94, 1], [0, 0, -130, -130, 54, 54, -74, -74]),
    { stiffness: 70, damping: 22, mass: 0.9 }
  );
  const truckX = useSpring(useTransform(p, [0, 0.9, 1], [0, 0, 340]), { stiffness: 55, damping: 20 });
  const dip = useSpring(useTransform(p, [0, 0.715, 0.735, 1], [0, 0, 4, 4]), { stiffness: 320, damping: 9 });

  // Pendulum sway: the load lags behind the trolley when it accelerates and swings past when it brakes.
  const trolleyVelocity = useVelocity(trolleyX);
  const swayTarget = useTransform(trolleyVelocity, v => (reduce ? 0 : Math.max(-46, Math.min(46, -v * 0.05))));
  const swaySpring = useSpring(swayTarget, { stiffness: 22, damping: 3.2, mass: 1 });
  const swayFree = useTransform(p, [0.06, 0.1, 0.62, 0.7], [0, 1, 1, 0]);
  const swayX = useTransform([swaySpring, swayFree], ([s, f]: number[]) => s * f);

  const containerX = useTransform([swayX, truckX], ([s, t]: number[]) => s + t);
  const containerY = useTransform([loadY, dip], ([l, d]: number[]) => l + d);
  const containerRot = useTransform(swayX, s => -s * 0.04);
  const spreaderY = useTransform([spreaderLift, dip], ([l, d]: number[]) => l + d);
  const ropes = useTransform([swayX, spreaderY], ([sx, sy]: number[]) => {
    const bottom = REST_TOP - SPREADER_H - 16 + sy;
    return [-44, -34, 34, 44].map(o => `M${o} ${ROPE_TOP} L${o + sx} ${bottom}`).join(" ");
  });

  const trolleySpin = useTransform(trolleyX, x => x * 5.7);
  const truckSpin = useTransform(truckX, x => (x / 32) * 57.3);
  const lockedOpacity = useTransform(p, [0.78, 0.81], [1, 0]);
  const releasedOpacity = useTransform(p, [0.78, 0.81], [0, 1]);
  const groundShadowOpacity = useTransform(p, [0.14, 0.22, 0.5, 0.64], [0, 0.55, 0.55, 0]);

  // Mobile camera: centre the load, clamped so the 190%-wide scene always covers the viewport.
  const narrow = useNarrow();
  const cameraX = useTransform([trolleyX, truckX], ([t, k]: number[]) =>
    `${Math.max(-14.7, Math.min(32.6, (849 - (t + k)) / 14.4))}%`
  );

  const farX = useTransform(p, [0, 1], [24, -24]);
  const midX = useTransform(p, [0, 1], [46, -46]);

  const introOpacity = useTransform(p, [0, 0.12, 0.2], [1, 1, 0]);
  const introY = useTransform(p, [0, 0.12, 0.2], [0, 0, -24]);
  const travelOpacity = useTransform(p, [0.22, 0.28, 0.52, 0.58], [0, 1, 1, 0]);
  const travelY = useTransform(p, [0.22, 0.28, 0.52, 0.58], [24, 0, 0, -24]);
  const dropOpacity = useTransform(p, [0.6, 0.66, 1], [0, 1, 1]);
  const dropY = useTransform(p, [0.6, 0.66, 1], [24, 0, 0]);
  const progressScale = useSpring(p, { stiffness: 90, damping: 26 });

  // Operator HUD: written straight to the DOM so scrolling never re-renders the scene.
  const statusRef = useRef<HTMLElement>(null);
  const trolleyRef = useRef<HTMLElement>(null);
  const hoistRef = useRef<HTMLElement>(null);
  const loadRef = useRef<HTMLElement>(null);
  const lockRef = useRef<HTMLElement>(null);

  const updateHud = () => {
    const progress = p.get();
    const status =
      progress < 0.06 ? "STANDBY" :
      progress < 0.2 ? "HOISTING" :
      progress < 0.5 ? "TRAVERSING" :
      progress < 0.72 ? "LOWERING" :
      progress < 0.8 ? "SECURED" :
      progress < 0.9 ? "HOIST CLEAR" : "DISPATCHED";
    const state = progress < 0.06 ? "idle" : progress < 0.8 ? "busy" : "done";
    const trolleyM = ((trolleyX.get() - TROLLEY_START) / (TROLLEY_END - TROLLEY_START)) * 24 + 4;
    const bottom = REST_TOP + loadY.get() + C_H;
    const hoistM = (GROUND - bottom) / PX_PER_M;
    const loaded = progress >= 0.07 && progress < 0.8;
    if (statusRef.current) {
      statusRef.current.textContent = status;
      statusRef.current.dataset.state = state;
    }
    if (trolleyRef.current) trolleyRef.current.textContent = `${trolleyM.toFixed(1)} m`;
    if (hoistRef.current) hoistRef.current.textContent = `${hoistM.toFixed(2)} m`;
    if (loadRef.current) loadRef.current.textContent = loaded ? "18.6 t" : "0.0 t";
    if (lockRef.current) {
      lockRef.current.textContent = progress < 0.8 ? "LOCKED" : "OPEN";
      lockRef.current.dataset.state = progress < 0.8 ? "locked" : "open";
    }
  };
  useMotionValueEvent(p, "change", updateHud);
  useMotionValueEvent(trolleyX, "change", updateHud);
  useMotionValueEvent(loadY, "change", updateHud);

  return (
    <section className="crane-sequence" id="crane" ref={ref}>
      <div className="crane-sticky">
        <motion.div
          className="crane-hud"
          aria-hidden="true"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease }}
        >
          <div className="hud-head"><span>RMG 03 · BLOCK C</span><b ref={statusRef} data-state="idle">STANDBY</b></div>
          <dl>
            <div><dt>TROLLEY</dt><dd ref={trolleyRef}>4.0 m</dd></div>
            <div><dt>HOIST</dt><dd ref={hoistRef}>2.59 m</dd></div>
            <div><dt>LOAD</dt><dd ref={loadRef}>0.0 t</dd></div>
            <div><dt>TWISTLOCKS</dt><dd ref={lockRef} data-state="locked">LOCKED</dd></div>
          </dl>
        </motion.div>

        <motion.svg
          className="crane-illustration"
          style={narrow ? { x: cameraX } : undefined}
          viewBox="0 0 1440 820"
          role="img"
          aria-labelledby="crane-title crane-description"
          preserveAspectRatio="xMidYMid meet"
        >
          <title id="crane-title">A gantry crane loads a container onto a truck at night</title>
          <desc id="crane-description">As you scroll, a rail-mounted gantry crane lifts the OCD container from a stack, carries it across the yard, lowers it onto a waiting truck, releases it, and the truck drives away.</desc>
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#07070c" />
              <stop offset="0.45" stopColor="#100d19" />
              <stop offset="0.68" stopColor="#21182d" />
              <stop offset="1" stopColor="#2a1d2c" />
            </linearGradient>
            <linearGradient id="apron" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1b1720" />
              <stop offset="0.35" stopColor="#141118" />
              <stop offset="1" stopColor="#09080b" />
            </linearGradient>
            <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#151221" />
              <stop offset="1" stopColor="#0b0a10" />
            </linearGradient>
            <linearGradient id="steelV" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#56505f" />
              <stop offset="0.35" stopColor="#3a3542" />
              <stop offset="0.7" stopColor="#24212a" />
              <stop offset="1" stopColor="#4a4452" />
            </linearGradient>
            <linearGradient id="steelH" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6c6575" />
              <stop offset="0.45" stopColor="#3b3643" />
              <stop offset="1" stopColor="#24212a" />
            </linearGradient>
            <linearGradient id="steelLight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a39cab" />
              <stop offset="1" stopColor="#4c4653" />
            </linearGradient>
            <linearGradient id="spreaderPaint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e1ae3c" />
              <stop offset="0.55" stopColor="#b6862a" />
              <stop offset="1" stopColor="#6e5016" />
            </linearGradient>
            <linearGradient id="paintOcd" x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor="#6a4f93" />
              <stop offset="0.5" stopColor="#4a3769" />
              <stop offset="1" stopColor="#2c2140" />
            </linearGradient>
            <linearGradient id="paintRust" x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor="#6d3a31" />
              <stop offset="1" stopColor="#36201d" />
            </linearGradient>
            <linearGradient id="paintSlate" x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor="#3b4a60" />
              <stop offset="1" stopColor="#1e2633" />
            </linearGradient>
            <linearGradient id="containerShade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe0c0" stopOpacity=".12" />
              <stop offset="0.3" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity=".42" />
            </linearGradient>
            <linearGradient id="streak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8a4a26" stopOpacity=".9" />
              <stop offset="1" stopColor="#8a4a26" stopOpacity="0" />
            </linearGradient>
            <pattern id="ribs" width="12" height="10" patternUnits="userSpaceOnUse">
              <rect width="3" height="10" fill="#fff" opacity=".1" />
              <rect x="3" width="5" height="10" fill="#000" opacity=".06" />
              <rect x="8" width="4" height="10" fill="#000" opacity=".24" />
            </pattern>
            <pattern id="hazard" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="14" fill="#d4a02c" />
              <rect x="7" width="7" height="14" fill="#16141a" />
            </pattern>
            <pattern id="ladder" width="10" height="9" patternUnits="userSpaceOnUse">
              <path d="M0 4.5 H10" stroke="#8e8798" strokeOpacity=".5" strokeWidth="1" />
            </pattern>
            <linearGradient id="cabPaint" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#4a4553" />
              <stop offset="0.5" stopColor="#2a2730" />
              <stop offset="1" stopColor="#17161b" />
            </linearGradient>
            <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8f8aa8" stopOpacity=".75" />
              <stop offset="0.45" stopColor="#2b2a3a" stopOpacity=".95" />
              <stop offset="0.55" stopColor="#5d5a74" stopOpacity=".8" />
              <stop offset="1" stopColor="#1a1924" />
            </linearGradient>
            <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d6d1dc" />
              <stop offset="0.4" stopColor="#6e6877" />
              <stop offset="0.6" stopColor="#a8a1b0" />
              <stop offset="1" stopColor="#3a3640" />
            </linearGradient>
            <radialGradient id="rim" cx="0.4" cy="0.35" r="0.8">
              <stop offset="0" stopColor="#bdb6c4" />
              <stop offset="0.6" stopColor="#6d6775" />
              <stop offset="1" stopColor="#3b3741" />
            </radialGradient>
            <linearGradient id="warmCone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffc47e" stopOpacity=".2" />
              <stop offset="1" stopColor="#ffc47e" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="coolCone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e3d9ff" stopOpacity=".07" />
              <stop offset="1" stopColor="#e3d9ff" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="pool" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#ffc98d" stopOpacity=".2" />
              <stop offset="1" stopColor="#ffc98d" stopOpacity="0" />
            </radialGradient>
            <filter id="haze" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40" /></filter>
            <filter id="lampBlur" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" /></filter>
            <filter id="softShadow" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="9" /></filter>
            <filter id="reflect" x="-100%" y="-50%" width="300%" height="200%"><feGaussianBlur stdDeviation="7 18" /></filter>
          </defs>

          {/* Night sky with sodium-light haze over the terminal */}
          <rect width="1440" height="820" fill="url(#sky)" />
          <ellipse cx="760" cy="560" rx="760" ry="120" fill="#8a5bc9" opacity=".16" filter="url(#haze)" />
          <ellipse cx="420" cy="570" rx="380" ry="70" fill="#ff9d55" opacity=".07" filter="url(#haze)" />

          {/* Far layer: container vessel at the quay and ship-to-shore cranes */}
          <motion.g style={{ x: reduce ? 0 : farX }}>
            <g opacity=".9">
              {SHIP_HEIGHTS.map((h, col) =>
                Array.from({ length: h }, (_, row) => (
                  <rect
                    key={`${col}-${row}`}
                    x={342 + col * 26}
                    y={517 - (row + 1) * 13}
                    width="24.5"
                    height="12.2"
                    fill={MUTED[(col * 3 + row * 5) % MUTED.length]}
                    opacity=".62"
                  />
                ))
              )}
              <path d="M300 517 H1150 L1128 552 H330 Z" fill="#0f0d14" />
              <path d="M300 517 H1150" stroke="#4a4155" strokeOpacity=".6" />
              <rect x="1112" y="438" width="40" height="80" fill="#15121b" />
              <rect x="1104" y="430" width="56" height="10" fill="#1a1720" />
              <path d="M1132 430 V398" stroke="#2a2531" strokeWidth="2" />
              <g fill="#ffd9a3" opacity=".75">
                {[0, 1, 2, 3, 4].map(i => <rect key={i} x={1116 + i * 7} y="446" width="4" height="2.5" />)}
                {[0, 2, 3].map(i => <rect key={i} x={1116 + i * 7} y="462" width="4" height="2.5" />)}
              </g>
              <g className="aviation" style={{ animationDelay: "1.1s" }}>
                <circle cx="1132" cy="396" r="2.4" fill="#ff4b4b" />
              </g>
            </g>
            <QuayCrane x={520} scale={0.82} delay="0s" />
            <QuayCrane x={890} scale={0.74} delay=".7s" />
            <rect x="-60" y="548" width="1560" height="14" fill="url(#water)" />
            <g className="shimmer" stroke="#c9a4ff" strokeOpacity=".22">
              <path d="M380 553 H470 M620 556 H660 M790 552 H880 M1010 557 H1040" />
            </g>
          </motion.g>

          {/* Yard apron */}
          <rect y="560" width="1440" height="260" fill="url(#apron)" />
          <path d="M0 561 H1440" stroke="#5c536a" strokeOpacity=".45" />

          {/* Mid layer: background stacks and high-mast lighting */}
          <motion.g style={{ x: reduce ? 0 : midX }}>
            {[
              { x: -30, cols: 5, rows: 3 },
              { x: 300, cols: 4, rows: 2 },
              { x: 560, cols: 6, rows: 3 },
              { x: 900, cols: 4, rows: 4 },
              { x: 1180, cols: 6, rows: 3 }
            ].map((block, b) =>
              Array.from({ length: block.cols * block.rows }, (_, i) => {
                const col = i % block.cols;
                const row = Math.floor(i / block.cols);
                if ((col + b) % 4 === 3 && row === block.rows - 1) return null;
                return (
                  <rect
                    key={`${b}-${i}`}
                    x={block.x + col * 44}
                    y={612 - (row + 1) * 17}
                    width="43"
                    height="16.4"
                    fill={MUTED[(col + row * 2 + b) % MUTED.length]}
                    opacity=".55"
                  />
                );
              })
            )}
            <MastLight x={340} />
            <MastLight x={780} />
            <MastLight x={1260} />
          </motion.g>

          {/* Light falling from the masts onto the wet asphalt */}
          <g style={{ mixBlendMode: "screen" }}>
            <path d="M318 306 H362 L560 700 H120 Z" fill="url(#warmCone)" />
            <path d="M758 306 H802 L1000 700 H560 Z" fill="url(#warmCone)" />
            <path d="M1238 306 H1282 L1480 700 H1040 Z" fill="url(#warmCone)" />
            <ellipse cx="340" cy="712" rx="260" ry="34" fill="url(#pool)" />
            <ellipse cx="780" cy="712" rx="260" ry="34" fill="url(#pool)" />
            <ellipse cx="1260" cy="712" rx="260" ry="34" fill="url(#pool)" />
            <g fill="#ffc78a" opacity=".2" filter="url(#reflect)">
              <ellipse cx="340" cy="760" rx="10" ry="48" />
              <ellipse cx="780" cy="760" rx="10" ry="48" />
              <ellipse cx="1260" cy="760" rx="10" ry="48" />
            </g>
          </g>

          {/* Crane rail and lane markings */}
          <path d="M0 701 H1440" stroke="#7b7386" strokeWidth="3" />
          <path d="M0 699.5 H1440" stroke="#d8cfe2" strokeOpacity=".25" />
          <path d="M0 746 H1440" stroke="#d4a02c" strokeOpacity=".32" strokeWidth="2.5" strokeDasharray="38 26" />
          <path d="M0 794 H1440" stroke="#e8e2ee" strokeOpacity=".12" strokeWidth="2" />
          <g className="svg-mono" fill="#d4a02c" opacity=".3" fontSize="11" letterSpacing="3">
            <text x="96" y="776">LANE 04</text>
            <text x="1220" y="776">LANE 04</text>
          </g>

          {/* Drifting fog */}
          <g className="fog fog-a">
            <ellipse cx="420" cy="610" rx="420" ry="40" fill="#b9a6d6" opacity=".05" filter="url(#haze)" />
          </g>
          <g className="fog fog-b">
            <ellipse cx="1060" cy="650" rx="460" ry="46" fill="#b9a6d6" opacity=".045" filter="url(#haze)" />
          </g>

          {/* Base container that the OCD container is stacked on */}
          <ellipse cx={TROLLEY_START} cy="704" rx="200" ry="8" fill="#000" opacity=".7" filter="url(#softShadow)" />
          <g transform={`translate(${TROLLEY_START} ${GROUND - C_H})`}>
            <ContainerBody paint="paintSlate" code="VSCU 118204 2" type="22G1" />
          </g>

          {/* Rail-mounted gantry crane */}
          <g>
            {/* legs */}
            <path d="M150 176 H214 L228 640 H136 Z" fill="url(#steelV)" stroke="#8a8294" strokeOpacity=".35" />
            <path d="M1226 176 H1290 L1304 640 H1212 Z" fill="url(#steelV)" stroke="#8a8294" strokeOpacity=".35" />
            <g stroke="#0c0b10" strokeOpacity=".55" strokeWidth="2">
              {[250, 330, 410, 490, 570].map(y => (
                <path key={y} d={`M${150 - (y - 176) * 0.03} ${y} H${214 + (y - 176) * 0.03} M${1226 - (y - 176) * 0.03} ${y} H${1290 + (y - 176) * 0.03}`} />
              ))}
            </g>
            <path d="M156 180 L144 636 M1232 180 L1220 636" stroke="#d6cee0" strokeOpacity=".16" strokeWidth="2" />
            {/* access ladders */}
            <rect x="192" y="196" width="10" height="436" fill="url(#ladder)" />
            <path d="M192 196 V632 M202 196 V632" stroke="#8e8798" strokeOpacity=".45" />
            {/* knee braces */}
            <path d="M210 258 L308 176 H330 L218 284 Z" fill="url(#steelH)" opacity=".9" />
            <path d="M1230 258 L1132 176 H1110 L1222 284 Z" fill="url(#steelH)" opacity=".9" />
            {/* sill beams with hazard striping, bogies on the rail */}
            <rect x="106" y="640" width="152" height="28" fill="url(#hazard)" opacity=".88" />
            <rect x="1182" y="640" width="152" height="28" fill="url(#hazard)" opacity=".88" />
            <path d="M106 640 H258 M1182 640 H1334" stroke="#f1d9a0" strokeOpacity=".35" />
            <rect x="116" y="668" width="132" height="16" fill="#1a181e" stroke="#59525f" strokeOpacity=".6" />
            <rect x="1192" y="668" width="132" height="16" fill="#1a181e" stroke="#59525f" strokeOpacity=".6" />
            <g fill="#111015" stroke="#7d7686" strokeWidth="3">
              <circle cx="144" cy="688" r="11" /><circle cx="220" cy="688" r="11" />
              <circle cx="1220" cy="688" r="11" /><circle cx="1296" cy="688" r="11" />
            </g>
            <g fill="#a47aff">
              <rect x="114" y="672" width="12" height="4" rx="2" /><rect x="1314" y="672" width="12" height="4" rx="2" />
            </g>

            {/* lattice girder */}
            <rect x="118" y="86" width="1204" height="18" fill="url(#steelH)" stroke="#9d95a7" strokeOpacity=".35" />
            <rect x="118" y="156" width="1204" height="18" fill="url(#steelH)" stroke="#9d95a7" strokeOpacity=".35" />
            <path d="M118 87 H1322" stroke="#e2d9ec" strokeOpacity=".3" />
            <g stroke="#4b4554" strokeWidth="6">
              {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${160 + i * 75} 104 V156`} />)}
            </g>
            <g stroke="#5a5363" strokeWidth="3.5">
              {Array.from({ length: 15 }, (_, i) => (
                <path key={i} d={i % 2 ? `M${160 + i * 75} 104 L${235 + i * 75} 156` : `M${160 + i * 75} 156 L${235 + i * 75} 104`} />
              ))}
            </g>
            <rect x="112" y="78" width="40" height="100" fill="url(#steelV)" stroke="#8a8294" strokeOpacity=".35" />
            <rect x="1288" y="78" width="40" height="100" fill="url(#steelV)" stroke="#8a8294" strokeOpacity=".35" />
            {/* walkway handrail */}
            <path d="M126 64 H1314" stroke="#9e96a8" strokeOpacity=".5" strokeWidth="2" />
            <path d="M126 74 H1314" stroke="#9e96a8" strokeOpacity=".25" />
            <g stroke="#9e96a8" strokeOpacity=".4">
              {Array.from({ length: 30 }, (_, i) => <path key={i} d={`M${130 + i * 41} 64 V86`} />)}
            </g>
            {/* electrical house */}
            <rect x="168" y="30" width="150" height="56" rx="2" fill="#2a2630" stroke="#8a8294" strokeOpacity=".4" />
            <g stroke="#0d0c11" strokeOpacity=".6">
              {[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M${232 + i * 10} 44 V72`} />)}
            </g>
            <text className="svg-mono" x="182" y="54" fontSize="12" fill="#e8e1ef" opacity=".7" letterSpacing="1.5">RMG 03</text>
            <text className="svg-mono" x="182" y="70" fontSize="8" fill="#e8e1ef" opacity=".4" letterSpacing="1.2">VAULTSCOPE</text>
            <g className="aviation">
              <circle cx="306" cy="26" r="3" fill="#ff4b4b" />
              <circle cx="306" cy="26" r="11" fill="#ff4b4b" opacity=".4" filter="url(#lampBlur)" />
            </g>
            <g className="aviation" style={{ animationDelay: ".4s" }}>
              <circle cx="1308" cy="60" r="3" fill="#ff4b4b" />
              <circle cx="1308" cy="60" r="11" fill="#ff4b4b" opacity=".4" filter="url(#lampBlur)" />
            </g>
            {/* floodlights under the girder */}
            {[420, 720, 1020].map(x => (
              <g key={x}>
                <rect x={x - 12} y="174" width="24" height="7" rx="1.5" fill="#2e2a34" />
                <rect x={x - 9} y="180" width="18" height="2.5" fill="#f4ecff" />
                <ellipse cx={x} cy="184" rx="34" ry="10" fill="#e9dfff" opacity=".35" filter="url(#lampBlur)" />
              </g>
            ))}
          </g>

          {/* Truck: European cab-over tractor with a skeletal container chassis */}
          <motion.g style={{ x: truckX }}>
            <ellipse cx="1100" cy="704" rx="340" ry="9" fill="#000" opacity=".75" filter="url(#softShadow)" />
            <motion.g style={{ y: dip }}>
              {/* chassis */}
              <rect x="782" y="600" width="412" height="14" fill="#201e25" stroke="#6f6879" strokeOpacity=".55" />
              <path d="M782 613 H1194" stroke="#000" strokeOpacity=".5" strokeWidth="2" />
              <rect x="790" y="594" width="22" height="7" fill="#2a2730" />
              <rect x="1148" y="594" width="22" height="7" fill="#2a2730" />
              <g fill="#cfc8d6"><rect x="803" y="590" width="6" height="5" rx="1" /><rect x="1151" y="590" width="6" height="5" rx="1" /></g>
              <rect x="1166" y="614" width="34" height="8" fill="#16151a" />
              {/* rear underride guard and tail lights */}
              <rect x="784" y="614" width="7" height="34" fill="#1a181e" />
              <rect x="772" y="646" width="30" height="6" fill="#2c2932" />
              <rect x="776" y="617" width="6" height="9" rx="1" fill="#ff3d3d" />
              <ellipse cx="776" cy="621" rx="14" ry="9" fill="#ff3d3d" opacity=".35" filter="url(#lampBlur)" />
              {/* landing gear */}
              <rect x="1116" y="614" width="7" height="44" fill="#2a2730" />
              <rect x="1110" y="656" width="19" height="5" fill="#3a3640" />
              {/* suspension */}
              <path d="M836 620 Q888 630 940 620" fill="none" stroke="#4a4552" strokeWidth="4" />
              <rect x="808" y="642" width="6" height="48" rx="1" fill="#0c0b0f" />
            </motion.g>
            <Wheel cx={852} cy={668} r={32} spin={truckSpin} />
            <Wheel cx={924} cy={668} r={32} spin={truckSpin} />

            {/* tractor */}
            <rect x="1150" y="614" width="266" height="18" fill="#17161b" />
            <rect x="1168" y="606" width="64" height="10" rx="2" fill="#2b2831" />
            <path d="M1194 600 C1220 560 1262 540 1292 522" fill="none" stroke="#d24a4a" strokeOpacity=".75" strokeWidth="2.5" />
            <path d="M1198 602 C1226 566 1266 548 1292 532" fill="none" stroke="#4d7bd6" strokeOpacity=".75" strokeWidth="2.5" />
            <rect x="1276" y="428" width="8" height="186" fill="url(#chrome)" />
            <rect x="1274" y="424" width="12" height="6" rx="1" fill="#8b8592" />
            {/* side skirt between the axles, fuel tank in front of it */}
            <path d="M1252 614 H1336 V656 Q1336 662 1330 662 H1258 Q1252 662 1252 656 Z" fill="#1a191f" stroke="#5f5868" strokeOpacity=".5" />
            <path d="M1254 616 H1334" stroke="#fff" strokeOpacity=".08" />
            <rect x="1256" y="620" width="66" height="30" rx="14" fill="url(#chrome)" />
            <path d="M1270 620 V650 M1308 620 V650" stroke="#2c2832" strokeOpacity=".7" />
            <path d="M1296 450 L1310 418 H1394 L1404 446 Z" fill="#35313c" stroke="#7c7486" strokeOpacity=".4" />
            <g fill="#ffb648">
              <circle cx="1322" cy="416" r="2" /><circle cx="1352" cy="416" r="2" /><circle cx="1382" cy="416" r="2" />
            </g>
            <path d="M1292 612 V470 Q1292 452 1310 450 L1398 446 Q1412 446 1414 462 L1420 598 Q1420 612 1406 612 Z" fill="url(#cabPaint)" stroke="#8c8496" strokeOpacity=".5" />
            <path d="M1402 462 L1414 462 L1418 540 L1406 540 Z" fill="url(#glass)" />
            <path d="M1330 466 H1392 L1398 528 H1330 Z" fill="url(#glass)" stroke="#0b0a0e" strokeWidth="2" />
            <path d="M1340 466 L1362 466 L1338 512 L1332 512 Z" fill="#fff" opacity=".1" />
            <rect x="1324" y="458" width="80" height="146" rx="4" fill="none" stroke="#0b0a0e" strokeOpacity=".7" strokeWidth="1.5" />
            <rect x="1332" y="540" width="16" height="3.5" rx="1.5" fill="#8f8898" />
            <rect x="1294" y="556" width="124" height="4" fill="#a47aff" />
            <text className="svg-mono" x="1332" y="586" fontSize="9" fill="#efe9f5" opacity=".7" letterSpacing="1.6">VAULTSCOPE</text>
            <path d="M1414 486 L1428 478" stroke="#2c2932" strokeWidth="3" />
            <rect x="1424" y="470" width="7" height="32" rx="2" fill="#24212a" stroke="#8c8496" strokeOpacity=".45" />
            <rect x="1406" y="566" width="16" height="46" rx="2" fill="#1e1c23" />
            <rect x="1412" y="576" width="10" height="8" rx="1.5" fill="#fff4dc" />
            <ellipse cx="1430" cy="580" rx="26" ry="12" fill="#fff0cc" opacity=".45" filter="url(#lampBlur)" />
            <g fill="#2a2730"><rect x="1338" y="616" width="18" height="4" /><rect x="1338" y="628" width="18" height="4" /></g>
            <Wheel cx={1224} cy={668} r={32} spin={truckSpin} />
            <Wheel cx={1366} cy={668} r={32} spin={truckSpin} />
          </motion.g>

          {/* Trolley, operator cab, hoist ropes, spreader and the OCD container */}
          <motion.g style={{ x: trolleyX }}>
            <path d="M-26 214 H26 L170 700 H-170 Z" fill="url(#coolCone)" style={{ mixBlendMode: "screen" }} />
            <motion.ellipse cx="0" cy="705" rx="190" ry="8" fill="#000" filter="url(#softShadow)" style={{ x: containerX, opacity: groundShadowOpacity }} />

            <motion.path d={ropes} fill="none" stroke="#c9c2cf" strokeWidth="2" strokeOpacity=".85" />

            <motion.g style={{ x: swayX, y: spreaderY }}>
              <g transform={`translate(0 ${REST_TOP - SPREADER_H})`}>
                <Spreader greenOpacity={lockedOpacity} amberOpacity={releasedOpacity} />
              </g>
            </motion.g>

            <motion.g style={{ x: containerX, y: containerY, rotate: containerRot, transformBox: "fill-box", transformOrigin: "50% 0%" }}>
              <g transform={`translate(0 ${REST_TOP})`}>
                <ContainerBody paint="paintOcd" code="VSCU 000001 4" type="22G1 · OCD">
                  <g fill="#f3ecfb">
                    <rect x="-118" y="62" width="34" height="6" rx="1" />
                    <rect x="-118" y="73" width="22" height="4" rx="1" />
                    <text x="-76" y="98" fontSize="48" fontWeight="700" letterSpacing="-2.5" opacity=".95">OCD</text>
                    <text className="svg-mono" x="-74" y="116" fontSize="8.5" letterSpacing="2.6" opacity=".7">ONE-CLICK DEPLOY</text>
                  </g>
                  <g className="svg-mono" fill="#efe7f6" opacity=".55" fontSize="7" letterSpacing="1">
                    <rect x="-158" y="118" width="40" height="20" fill="none" stroke="#efe7f6" strokeOpacity=".5" />
                    <text x="-154" y="127">CSC</text>
                    <text x="-154" y="135">SAFETY</text>
                    <text x="96" y="128" textAnchor="end">MAX GROSS 30,480 KG</text>
                    <text x="96" y="137" textAnchor="end">TARE 2,230 KG</text>
                  </g>
                  <text className="svg-mono" x="160" y="29" textAnchor="end" fontSize="9" fill="#efe7f6" opacity=".55" letterSpacing="1.6">VAULTSCOPE</text>
                </ContainerBody>
              </g>
            </motion.g>

            {/* trolley frame riding the girder */}
            <rect x="-66" y="174" width="132" height="34" rx="3" fill="url(#steelH)" stroke="#a69eb0" strokeOpacity=".55" />
            <path d="M-66 175 H66" stroke="#efe6f7" strokeOpacity=".3" />
            <circle cx="0" cy="191" r="11" fill="#1c1a21" stroke="#b9b1c1" strokeOpacity=".6" />
            <g stroke="#cfc8d6" strokeOpacity=".35">
              <path d="M-9 186 H9 M-10 191 H10 M-9 196 H9" />
            </g>
            <g fill="#17151b" stroke="#bfb7c7" strokeOpacity=".7">
              <circle cx="-39" cy="210" r="6" /><circle cx="39" cy="210" r="6" />
            </g>
            <Wheel cx={-46} cy={166} r={10} spin={trolleySpin} />
            <Wheel cx={46} cy={166} r={10} spin={trolleySpin} />
            {/* operator cab */}
            <path d="M66 186 H84 V198 H66Z" fill="#2e2a34" />
            <path d="M82 184 H142 Q148 184 148 190 V236 L140 246 H88 Q82 246 82 240 Z" fill="#2b2731" stroke="#9c94a6" strokeOpacity=".45" />
            <path d="M90 192 H140 V232 L134 240 H90 Z" fill="url(#glass)" />
            <rect x="96" y="214" width="20" height="18" rx="4" fill="#ffcf94" opacity=".25" />
            <circle cx="106" cy="210" r="4" fill="#0e0d12" opacity=".7" />
            <path d="M-9 208 H9 V214 H-9Z" fill="#f2ebff" />
          </motion.g>

          {/* Foreground vignette */}
          <rect y="760" width="1440" height="60" fill="#070609" opacity=".35" />
        </motion.svg>

        <div className="crane-copy" aria-live="off">
          <motion.div className="crane-caption" style={{ opacity: introOpacity, y: introY }}>
            <span className="eyebrow">01 / THE LIFT</span>
            <h2>Every stack <em>starts somewhere.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: travelOpacity, y: travelY }}>
            <span className="eyebrow">02 / THE MOVE</span>
            <h2>Move the pieces <em>into place.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: dropOpacity, y: dropY }}>
            <span className="eyebrow">03 / THE DROP</span>
            <h2>Ready for <em>what&apos;s next.</em></h2>
          </motion.div>
        </div>

        <div className="crane-footer">
          <span>SCROLL TO OPERATE</span>
          <div className="crane-track"><motion.i style={{ scaleX: progressScale }} /></div>
          <span>LOAD / 001</span>
        </div>
      </div>
    </section>
  );
}
