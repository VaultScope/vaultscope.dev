"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue
} from "motion/react";
import { PortSequence } from "./_components/port-sequence";
import { HeroPreview } from "./_components/hero-preview";

const subdomains = [
  { name: "ocd", description: "One-Click Deploy", status: "In development" },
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
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", y => setScrolled(y > 24));

  return (
    <motion.header
      className={`site-nav${scrolled ? " is-scrolled" : ""}`}
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease }}
    >
      <a className="brand" href="#top" aria-label="OCD — back to top">
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span className="brand-name">OCD</span>
        <span className="brand-by">by VaultScope</span>
      </a>
      <nav aria-label="Main navigation">
        <a href="#project">The project</a>
        <a href="#ecosystem">Ecosystem</a>
        <a href="#vaultscope">About</a>
      </nav>
      <a className="nav-external" href="https://vaultscope.de" target="_blank" rel="noreferrer">
        vaultscope.de <span aria-hidden="true">↗</span>
      </a>
    </motion.header>
  );
}

function Line({ children, delay }: { children: ReactNode; delay: number }) {
  const reduce = useReducedMotion();
  return (
    <span className="line">
      <motion.span
        initial={reduce ? false : { y: "108%", rotate: 2.5 }}
        animate={{ y: "0%", rotate: 0 }}
        transition={{ duration: 1.15, delay, ease }}
      >
        {children}
      </motion.span>
    </span>
  );
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, -110]);
  const opacity = useTransform(scrollYProgress, [0, 0.7, 1], [1, 0.4, 0]);
  const previewY = useTransform(scrollYProgress, [0, 1], [0, -60]);

  return (
    <section className="hero" id="top" ref={ref}>
      <div className="hero-backdrop" aria-hidden="true">
        <div className="hero-grid" />
        <div className="hero-orb hero-orb-a" />
        <div className="hero-orb hero-orb-b" />
      </div>
      <div className="hero-inner">
        <motion.div className="hero-content" style={reduce ? undefined : { y, opacity }}>
          <motion.p
            className="eyebrow"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15, ease }}
          >
            <span className="eyebrow-rule" /> A VAULTSCOPE PROJECT
          </motion.p>
          <h1>
            <Line delay={0.22}>Built to move</Line>
            <Line delay={0.34}><span className="accent">what&apos;s next.</span></Line>
          </h1>
          <motion.div
            className="hero-support"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.7, ease }}
          >
            <p>OCD — One-Click Deploy — is a VaultScope project that takes container images and the building blocks behind modern applications from discovery to running, in a single click.</p>
            <div className="hero-actions">
              <a href="#crane" className="button-primary">Explore the idea <span aria-hidden="true">↓</span></a>
              <a href="#ecosystem" className="button-ghost">See the ecosystem</a>
            </div>
          </motion.div>
        </motion.div>
        <motion.div className="hero-visual" style={reduce ? undefined : { y: previewY }}>
          <HeroPreview />
        </motion.div>
      </div>
      <motion.div
        className="hero-bottomline"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 1.2 }}
      >
        <span><i className="live-dot" /> IN DEVELOPMENT</span>
        <span className="scroll-cue" aria-hidden="true"><i /></span>
        <span>SCROLL TO EXPLORE</span>
      </motion.div>
    </section>
  );
}

function Word({ children, progress, range }: {
  children: string;
  progress: MotionValue<number>;
  range: [number, number];
}) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  const y = useTransform(progress, range, [6, 0]);
  return <motion.span className="word" style={{ opacity, y }}>{children}</motion.span>;
}

function ScrollLitStatement({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 50%"] });
  const words = text.split(" ");
  if (reduce) return <p className="project-statement" ref={ref}>{text}</p>;
  return (
    <p className="project-statement" ref={ref}>
      {words.map((word, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>{word}</Word>
      ))}
    </p>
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
            transition={{ duration: 0.75, delay: index * 0.08, ease }}
          >
            <span className="domain-index">0{index + 1}</span>
            <strong>{item.name}</strong>
            <span className="domain-description">{item.description}</span>
            <code>{item.name}.vaultscope.dev</code>
            <span className={`domain-status ${item.status === "In development" ? "is-active" : ""}`}><i />{item.status}</span>
            <span className="domain-arrow" aria-hidden="true">→</span>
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
  const y = useTransform(scrollYProgress, [0, 1], [50, -50]);
  const rotate = useTransform(scrollYProgress, [0, 1], [-12, 12]);

  return (
    <section className="vaultscope section-shell" id="vaultscope" ref={ref}>
      <motion.div className="vaultscope-symbol" aria-hidden="true" style={reduce ? undefined : { y }}>
        <motion.div className="symbol-rings" style={reduce ? undefined : { rotate }}>
          <span className="ring ring-outer"><i /></span>
          <span className="ring ring-mid"><i /></span>
          <span className="ring ring-inner" />
        </motion.div>
        <span className="symbol-letter">V</span>
      </motion.div>
      <div className="vaultscope-copy-block">
        <Reveal>
          <p className="eyebrow">ABOUT VAULTSCOPE</p>
          <h2>Beyond today.<br /><span>Built for what&apos;s next.</span></h2>
          <p className="vaultscope-description">VaultScope is an independent technology brand focused on infrastructure, hosting and software. We build practical services and tools with a long-term mindset — from the systems that power applications to the experiences built on top of them.</p>
          <a className="text-link" href="https://vaultscope.de" target="_blank" rel="noreferrer">Visit VaultScope <span aria-hidden="true">↗</span></a>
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
      <PortSequence />
      <section className="project-note section-shell" id="project">
        <Reveal>
          <p className="eyebrow">OCD / THE PROJECT</p>
        </Reveal>
        <ScrollLitStatement text="A focused place to discover container images, understand the tools around them, and find the building blocks for what you want to run." />
      </section>
      <Ecosystem />
      <AboutVaultScope />
      <footer className="footer section-shell">
        <p>A VaultScope project.</p>
        <span>© {new Date().getFullYear()} VAULTSCOPE</span>
        <a href="#top">Back to top ↑</a>
      </footer>
    </main>
  );
}
