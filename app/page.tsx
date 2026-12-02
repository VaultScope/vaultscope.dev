"use client";

import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform
} from "motion/react";

const subdomains = [
  { name: "ocd", description: "Container directory", status: "In development" },
  { name: "api", description: "Programmatic access", status: "Planned" },
  { name: "docs", description: "Guides and documentation", status: "Planned" },
  { name: "status", description: "Platform availability", status: "Planned" }
];

const ease = [0.22, 1, 0.36, 1] as const;

function Reveal({ children, className = "", delay = 0 }: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28, filter: "blur(7px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.9, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 28, restDelta: 0.001 });
  return <motion.div className="scroll-progress" style={{ scaleX }} />;
}

function Navigation() {
  return (
    <header className="site-nav">
      <nav aria-label="Main navigation">
        <a href="#project">The project</a>
        <a href="#ecosystem">Ecosystem</a>
        <a href="#vaultscope">About VaultScope</a>
      </nav>
      <a className="nav-external" href="https://vaultscope.de" target="_blank" rel="noreferrer">
        VAULTSCOPE.DE <span>↗</span>
      </a>
    </header>
  );
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, -90]);
  const opacity = useTransform(scrollYProgress, [0, 0.75, 1], [1, 0.45, 0]);

  return (
    <section className="hero" id="top" ref={ref}>
      <div className="hero-backdrop" />
      <motion.div className="hero-content" style={reduce ? undefined : { y, opacity }}>
        <motion.p
          className="eyebrow"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease }}
        >
          <span className="eyebrow-rule" /> A VAULTSCOPE PROJECT
        </motion.p>
        <motion.h1
          initial={reduce ? false : { opacity: 0, y: 35, filter: "blur(12px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1.15, delay: 0.25, ease }}
        >
          Built to move<br /><span>what&apos;s next.</span>
        </motion.h1>
        <motion.div
          className="hero-support"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.62, ease }}
        >
          <p>OCD is a VaultScope project focused on discovering container images and the building blocks behind modern applications.</p>
          <a href="#crane" className="scroll-link">Explore the idea <span>↓</span></a>
        </motion.div>
      </motion.div>
      <div className="hero-bottomline"><span>OPEN CONTAINER DIRECTORY</span><span>SCROLL TO EXPLORE</span></div>
    </section>
  );
}

function CraneSequence() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // Scroll is the timeline: travel across the gantry, lower onto the trailer, then release the rigging.
  const trolleyX = useSpring(
    useTransform(scrollYProgress, [0, 0.12, 0.49, 0.9, 1], [420, 420, 1015, 1015, 1015]),
    { stiffness: 75, damping: 25, mass: 0.8 }
  );
  const loadY = useSpring(
    useTransform(scrollYProgress, [0, 0.42, 0.72, 0.84, 1], [0, 0, 110, 110, 110]),
    { stiffness: 78, damping: 24, mass: 0.85 }
  );
  const hoistY = useSpring(
    useTransform(scrollYProgress, [0, 0.42, 0.72, 0.84, 0.96, 1], [0, 0, 110, 110, 43, 36]),
    { stiffness: 82, damping: 26, mass: 0.8 }
  );
  const cablePath = useTransform(hoistY, value => `M 0 157 L 0 ${282 + value}`);
  const slingOpacity = useTransform(scrollYProgress, [0, 0.82, 0.94, 1], [1, 1, 0.45, 0]);
  const introOpacity = useTransform(scrollYProgress, [0, 0.08, 0.27, 0.34], [1, 1, 0, 0]);
  const travelOpacity = useTransform(scrollYProgress, [0.34, 0.42, 0.58, 0.66], [0, 1, 1, 0]);
  const setdownOpacity = useTransform(scrollYProgress, [0.67, 0.76, 0.9, 1], [0, 1, 1, 1]);
  const progressScale = useSpring(scrollYProgress, { stiffness: 90, damping: 26 });
  const shadowOpacity = useTransform(scrollYProgress, [0, 0.55, 0.82, 1], [0.1, 0.1, 0.6, 0.48]);

  return (
    <section className="crane-sequence" id="crane" ref={ref}>
      <div className="crane-sticky">
        <div className="crane-topline">
          <span>THE IDEA IN MOTION</span>
          <span>FIG. 001 — CONTAINER LOGISTICS</span>
        </div>

        <svg
          className="crane-illustration"
          viewBox="0 0 1440 820"
          role="img"
          aria-labelledby="crane-title crane-description"
          preserveAspectRatio="xMidYMid meet"
        >
          <title id="crane-title">A gantry crane loads a container onto a truck</title>
          <desc id="crane-description">As you scroll, a crane carries a shipping container across the scene, lowers it onto a waiting truck and releases the lifting cable.</desc>
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#101018" />
              <stop offset="0.62" stopColor="#111018" />
              <stop offset="1" stopColor="#17141b" />
            </linearGradient>
            <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6b6574" />
              <stop offset="0.32" stopColor="#302d37" />
              <stop offset="0.72" stopColor="#1d1b23" />
              <stop offset="1" stopColor="#514b59" />
            </linearGradient>
            <linearGradient id="steelLight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9b93a4" />
              <stop offset="1" stopColor="#48424e" />
            </linearGradient>
            <linearGradient id="containerPaint" x1="0" y1="0" x2="0.9" y2="1">
              <stop offset="0" stopColor="#635080" />
              <stop offset="0.28" stopColor="#3a2d4d" />
              <stop offset="1" stopColor="#211c2b" />
            </linearGradient>
            <linearGradient id="containerTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#a38bbc" />
              <stop offset="1" stopColor="#514263" />
            </linearGradient>
            <linearGradient id="truckPaint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#55515c" />
              <stop offset="1" stopColor="#24232b" />
            </linearGradient>
            <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#27232d" />
              <stop offset="1" stopColor="#0b0a0e" />
            </linearGradient>
            <pattern id="containerRibs" width="17" height="190" patternUnits="userSpaceOnUse">
              <path d="M 1 0 V 190" stroke="#c2b0d7" strokeOpacity=".17" strokeWidth="1" />
              <path d="M 4 0 V 190" stroke="#0b0910" strokeOpacity=".24" strokeWidth="2" />
            </pattern>
            <filter id="softGlow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="24" />
            </filter>
            <filter id="shadow" x="-30%" y="-30%" width="160%" height="180%">
              <feGaussianBlur stdDeviation="12" />
            </filter>
          </defs>

          {/* Port at dusk */}
          <rect width="1440" height="820" fill="url(#sky)" />
          <ellipse cx="970" cy="520" rx="560" ry="210" fill="#65458a" opacity=".1" filter="url(#softGlow)" />
          <path d="M0 548 H1440 V820 H0Z" fill="#0c0b10" />
          <g opacity=".22" fill="#514a59">
            <path d="M0 530V420h70v110h18V460h58v70h22V390h42v140h46V445h64v85h30V410h48v120h40V470h65v60h35V430h65v100h60V460h48v70h45V410h50v120h40V470h65v60h30V430h55v100h55V465h70v65h70v-90h55v90h80v-70h76v70h40v-95h65v95h100v-120h48v120h70v-80h70v80h40v-60h80v60h25v-100h80v100h35v-45h60v45h40v-30h55v30h45v-90h70v90h35v-65h80v65h40v-120h90v120h40v-75h60v75h50v-50h80v50h40v-90h80v90h60v-50h60v50h50v-100h60v100h50v-60h60v60h50v-30h50v30h60v-80h80v80h50v-40h60v40h50v-55h60v55h40v-80h80v80h50v-30h70v30h50v-50h70v50h50v-80h80v80h80v-45h60v45h40v-90h80v90h60v-40h60v40h30z" transform="translate(-160 0) scale(.9 1)" />
          </g>
          <path d="M0 584 H1440" stroke="#82788c" strokeOpacity=".22" />
          <g opacity=".55" fill="#c09bff">
            <circle cx="180" cy="480" r="2" /><circle cx="327" cy="448" r="2" /><circle cx="590" cy="482" r="2" />
            <circle cx="705" cy="455" r="2" /><circle cx="1125" cy="474" r="2" /><circle cx="1350" cy="445" r="2" />
          </g>

          {/* Gantry crane frame */}
          <g>
            <path d="M145 116 H1295 L1280 160 H160Z" fill="url(#steel)" stroke="#8c8493" strokeOpacity=".5" />
            <path d="M156 125 H1284" stroke="#b0a7b8" strokeOpacity=".55" strokeWidth="3" />
            <path d="M164 151 H1278" stroke="#08080b" strokeOpacity=".8" strokeWidth="8" />
            <path d="M175 160 L136 690 H183 L222 160Z" fill="url(#steel)" stroke="#827a8b" strokeOpacity=".45" />
            <path d="M1220 160 L1262 690 H1309 L1267 160Z" fill="url(#steel)" stroke="#827a8b" strokeOpacity=".45" />
            <path d="M150 610 L196 610 L190 690 H134Z M1255 610 H1301 L1310 690 H1264Z" fill="#292630" stroke="#827a8b" strokeOpacity=".35" />
            <g stroke="#9991a1" strokeOpacity=".3" strokeWidth="2" fill="none">
              <path d="M160 180 L196 250 L154 320 L187 390 L147 460 L178 530 L139 600" />
              <path d="M1270 180 L1232 250 L1278 320 L1243 390 L1285 460 L1250 530 L1295 600" />
              <path d="M160 180 L222 250 L153 320 L214 390 L145 460 L208 530 L139 600" />
              <path d="M1270 180 L1208 250 L1278 320 L1217 390 L1285 460 L1223 530 L1295 600" />
            </g>
            <g stroke="#b6aebe" strokeOpacity=".45" strokeWidth="2">
              {Array.from({ length: 14 }).map((_, i) => <line key={i} x1={190 + i * 80} y1="118" x2={230 + i * 80} y2="157" />)}
            </g>
            <path d="M155 690 H200 M1258 690 H1313" stroke="#9b93a4" strokeWidth="6" />
            <g fill="#a27aff" opacity=".8">
              <rect x="147" y="674" width="14" height="4" rx="2" /><rect x="1280" y="674" width="14" height="4" rx="2" />
            </g>
          </g>

          {/* Yard floor and light falloff */}
          <path d="M0 696 H1440 V820 H0Z" fill="url(#ground)" />
          <path d="M0 698 H1440" stroke="#8a8292" strokeOpacity=".35" />
          <g stroke="#9b8ba9" strokeOpacity=".12" strokeWidth="2">
            <path d="M0 750 H1440 M0 788 H1440" />
            <path d="M170 700 L70 820 M470 700 L390 820 M1000 700 L1090 820 M1320 700 L1410 820" />
          </g>
          <ellipse cx="1020" cy="690" rx="350" ry="34" fill="#000" opacity=".65" filter="url(#shadow)" />

          {/* Truck: trailer and tractor */}
          <g>
            <path d="M750 622 H1245 V652 H750Z" fill="#17161d" stroke="#77717c" strokeOpacity=".6" />
            <path d="M768 613 H1234 V627 H768Z" fill="url(#steelLight)" />
            <path d="M776 630 H1228" stroke="#c5bdca" strokeOpacity=".28" strokeWidth="2" />
            <path d="M1227 543 L1264 514 H1350 Q1375 514 1388 546 L1398 620 H1227Z" fill="url(#truckPaint)" stroke="#77717f" strokeOpacity=".7" />
            <path d="M1268 527 H1345 Q1360 527 1369 545 L1381 568 H1262Z" fill="#22212a" stroke="#a69cad" strokeOpacity=".45" />
            <path d="M1274 532 H1343 L1360 562 H1264Z" fill="#9a9cac" opacity=".65" />
            <path d="M1245 574 H1389 V612 H1245Z" fill="#312f39" />
            <path d="M1250 579 H1374" stroke="#b7aebc" strokeOpacity=".32" />
            <path d="M1390 577 H1400 V599 H1390Z" fill="#d5b6a1" opacity=".75" />
            <path d="M1240 615 H1400" stroke="#c4bccc" strokeOpacity=".35" strokeWidth="3" />
            <g fill="#111015" stroke="#77717e" strokeWidth="7">
              <circle cx="835" cy="657" r="36" /><circle cx="1147" cy="657" r="36" /><circle cx="1300" cy="657" r="36" /><circle cx="1365" cy="657" r="36" />
            </g>
            <g fill="#6b6672" stroke="#bab2c0" strokeOpacity=".55" strokeWidth="2">
              <circle cx="835" cy="657" r="13" /><circle cx="1147" cy="657" r="13" /><circle cx="1300" cy="657" r="13" /><circle cx="1365" cy="657" r="13" />
            </g>
            <path d="M768 649 H1230" stroke="#a59da9" strokeOpacity=".28" strokeWidth="3" />
            <path d="M1252 614 H1387" stroke="#0e0d12" strokeWidth="7" />
            <path d="M755 605 H1230" stroke="#c1bac8" strokeOpacity=".18" strokeWidth="2" />
            <rect x="1283" y="588" width="22" height="4" rx="2" fill="#a47aff" />
          </g>

          {/* Container shadow moves with the load */}
          <motion.ellipse cx="1018" cy="616" rx="198" ry="13" fill="#050507" style={{ opacity: reduce ? 0.1 : shadowOpacity }} />

          {/* Trolley, hoist cable, spreader and container */}
          <motion.g style={reduce ? undefined : { x: trolleyX }}>
            <g>
              <rect x="-42" y="140" width="84" height="19" rx="3" fill="#27242d" stroke="#a29aa9" strokeOpacity=".7" />
              <rect x="-29" y="134" width="58" height="9" rx="3" fill="#8c8494" />
              <circle cx="-28" cy="145" r="7" fill="#14131a" stroke="#aba3b2" strokeWidth="2" />
              <circle cx="28" cy="145" r="7" fill="#14131a" stroke="#aba3b2" strokeWidth="2" />
              <rect x="-10" y="157" width="20" height="15" fill="#6e6677" />
              <path d="M0 172 V180" stroke="#d5cbdc" strokeWidth="3" />
            </g>
            <motion.path d={reduce ? "M 0 157 L 0 282" : cablePath} fill="none" stroke="#c1bac7" strokeWidth="3" />
            <motion.g style={reduce ? undefined : { y: hoistY }}>
              <path d="M-7 282 V292 Q-7 303 0 303 Q7 303 7 292 V282" fill="none" stroke="#a9a0b0" strokeWidth="4" />
              <rect x="-192" y="293" width="384" height="12" rx="3" fill="url(#steelLight)" stroke="#c4bacb" strokeOpacity=".65" />
              <path d="M-176 305 L-176 312 M176 305 L176 312" stroke="#d4cbd9" strokeWidth="3" />
              <motion.g style={{ opacity: reduce ? 1 : slingOpacity }} stroke="#c6bfcb" strokeWidth="2.5" fill="none">
                <path d="M-176 310 L-177 315 M176 310 L177 315" />
              </motion.g>
              <g stroke="#aaa2b0" strokeWidth="2" fill="none">
                <path d="M-189 295 L-189 307 M189 295 L189 307" />
              </g>
            </motion.g>
            <motion.g style={reduce ? undefined : { y: loadY }}>
              <g transform="translate(-185 315)">
                <rect x="0" y="0" width="370" height="190" rx="2" fill="url(#containerPaint)" stroke="#b6a4c8" strokeOpacity=".8" strokeWidth="2" />
                <path d="M0 0 L18 -12 H370 L352 0Z" fill="url(#containerTop)" opacity=".7" />
                <path d="M370 0 L388 -12 V178 L370 190Z" fill="#1c1824" stroke="#8f7da7" strokeOpacity=".6" />
                <rect x="3" y="3" width="364" height="184" fill="url(#containerRibs)" />
                <path d="M11 9 V181 M359 9 V181" stroke="#c4b4d2" strokeOpacity=".35" strokeWidth="3" />
                <path d="M0 13 H370 M0 177 H370" stroke="#d1bfdc" strokeOpacity=".28" strokeWidth="2" />
                <g fill="#e6dcef" opacity=".88">
                  <path d="M39 62 H76 V68 H39Z M39 73 H65 V77 H39Z" />
                  <text x="92" y="99" fontSize="42" fontWeight="600" letterSpacing="-3">OCD</text>
                  <text x="95" y="119" fontSize="8" letterSpacing="2.2">OPEN CONTAINER DIRECTORY</text>
                  <text x="40" y="153" fontSize="7" letterSpacing="1.7" opacity=".65">VAULTSCOPE / CARGO 001</text>
                </g>
                <g stroke="#d2c4dc" strokeOpacity=".55" fill="none" strokeWidth="2">
                  <path d="M14 14 h13 v13 M356 14 h-13 v13 M14 176 h13 v-13 M356 176 h-13 v-13" />
                </g>
                <g fill="#211b29" stroke="#9584a8" strokeOpacity=".7">
                  <rect x="12" y="-2" width="11" height="8" /><rect x="347" y="-2" width="11" height="8" />
                  <rect x="12" y="184" width="11" height="8" /><rect x="347" y="184" width="11" height="8" />
                </g>
              </g>
            </motion.g>
          </motion.g>

          {/* Small scale markings and reflective pools */}
          <g opacity=".45" fill="#b99be8">
            <rect x="206" y="716" width="65" height="2" /><rect x="288" y="716" width="18" height="2" />
            <rect x="590" y="716" width="90" height="2" /><rect x="695" y="716" width="22" height="2" />
            <rect x="1160" y="716" width="54" height="2" />
          </g>
          <g fill="#b6a4cd" opacity=".35">
            <ellipse cx="1000" cy="714" rx="135" ry="3" /><ellipse cx="1300" cy="714" rx="55" ry="2" />
          </g>
        </svg>

        <div className="crane-copy" aria-live="off">
          <motion.div className="crane-caption" style={{ opacity: introOpacity }}>
            <span className="eyebrow">01 / THE LIFT</span>
            <h2>Every stack<br /><em>starts somewhere.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: travelOpacity }}>
            <span className="eyebrow">02 / THE MOVE</span>
            <h2>Move the pieces<br /><em>into place.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: setdownOpacity }}>
            <span className="eyebrow">03 / THE DROP</span>
            <h2>Ready for<br /><em>what&apos;s next.</em></h2>
          </motion.div>
        </div>

        <div className="crane-footer">
          <span>SCROLL TO OPERATE</span>
          <div className="crane-track"><motion.i style={{ scaleX: progressScale }} /></div>
          <span>LOAD / 001</span>
        </div>
        <div className="crane-edge-note">VAULTSCOPE / INFRASTRUCTURE IN MOTION</div>
      </div>
    </section>
  );
}

function Ecosystem() {
  return (
    <section className="ecosystem section-shell" id="ecosystem">
      <div className="section-heading">
        <Reveal>
          <p className="eyebrow">THE ECOSYSTEM</p>
          <h2>One platform.<br /><span>Many entry points.</span></h2>
        </Reveal>
        <Reveal delay={0.12}>
          <p className="section-description">VaultScope projects live across dedicated subdomains. Each has a clear purpose, connected by one shared infrastructure vision.</p>
        </Reveal>
      </div>

      <div className="domain-list">
        {subdomains.map((item, index) => (
          <motion.div
            className="domain-row"
            key={item.name}
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.45 }}
            transition={{ duration: 0.75, delay: index * 0.06, ease }}
          >
            <span className="domain-index">0{index + 1}</span>
            <strong>{item.name}</strong>
            <span className="domain-description">{item.description}</span>
            <code>{item.name}.vaultscope.dev</code>
            <span className={`domain-status ${item.status === "In development" ? "is-active" : ""}`}><i />{item.status}</span>
          </motion.div>
        ))}
      </div>
      <p className="domain-note">Subdomains and service availability may change as the ecosystem evolves.</p>
    </section>
  );
}

function AboutVaultScope() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [42, -42]);

  return (
    <section className="vaultscope section-shell" id="vaultscope" ref={ref}>
      <motion.div className="vaultscope-symbol" aria-hidden="true" style={reduce ? undefined : { y }}>
        <span>V</span>
      </motion.div>
      <div className="vaultscope-copy-block">
        <Reveal>
          <p className="eyebrow">ABOUT VAULTSCOPE</p>
          <h2>Beyond today.<br /><span>Built for what&apos;s next.</span></h2>
          <p className="vaultscope-description">VaultScope is an independent technology brand focused on infrastructure, hosting and software. We build practical services and tools with a long-term mindset — from the systems that power applications to the experiences built on top of them.</p>
          <a className="text-link" href="https://vaultscope.de" target="_blank" rel="noreferrer">Visit VaultScope <span>↗</span></a>
        </Reveal>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <main>
      <ScrollProgress />
      <Navigation />
      <Hero />
      <CraneSequence />
      <section className="project-note section-shell" id="project">
        <Reveal>
          <p className="eyebrow">OCD / THE PROJECT</p>
          <p className="project-statement">A focused place to discover container images, understand the tools around them, and find the building blocks for what you want to run.</p>
        </Reveal>
      </section>
      <Ecosystem />
      <AboutVaultScope />
      <footer className="footer section-shell">
        <p>A VaultScope project.</p>
        <span>© {new Date().getFullYear()} VAULTSCOPE</span>
        <a href="#top">BACK TO TOP ↑</a>
      </footer>
    </main>
  );
}
