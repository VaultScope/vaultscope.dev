"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import FramePlayer from "./port/frame-player";
import { stateAt } from "./port/timeline";

const ease = [0.22, 1, 0.36, 1] as const;

export function PortSequence() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);

  // Only render frames while the sequence is on screen.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const introOpacity = useTransform(p, [0, 0.12, 0.17], [1, 1, 0]);
  const introY = useTransform(p, [0, 0.12, 0.17], [0, 0, -20]);
  const liftOpacity = useTransform(p, [0.16, 0.2, 0.27, 0.31], [0, 1, 1, 0]);
  const liftY = useTransform(p, [0.16, 0.2, 0.27, 0.31], [20, 0, 0, -20]);
  const moveOpacity = useTransform(p, [0.31, 0.35, 0.52, 0.56], [0, 1, 1, 0]);
  const moveY = useTransform(p, [0.31, 0.35, 0.52, 0.56], [20, 0, 0, -20]);
  const dropOpacity = useTransform(p, [0.58, 0.62, 1], [0, 1, 1]);
  const dropY = useTransform(p, [0.58, 0.62, 1], [20, 0, 0]);
  const progressScale = useSpring(p, { stiffness: 90, damping: 26 });

  // Operator HUD written straight to the DOM; scrolling never re-renders React here.
  const statusRef = useRef<HTMLElement>(null);
  const slewRef = useRef<HTMLElement>(null);
  const trolleyRef = useRef<HTMLElement>(null);
  const hoistRef = useRef<HTMLElement>(null);
  const loadRef = useRef<HTMLElement>(null);
  const lockRef = useRef<HTMLElement>(null);
  useMotionValueEvent(p, "change", progress => {
    const s = stateAt(progress);
    if (statusRef.current) {
      statusRef.current.textContent = s.status;
      statusRef.current.dataset.state = s.state;
    }
    if (slewRef.current) slewRef.current.textContent = `${((s.slew * 180) / Math.PI).toFixed(1)}°`;
    if (trolleyRef.current) trolleyRef.current.textContent = `${s.radius.toFixed(1)} m`;
    if (hoistRef.current) hoistRef.current.textContent = `${s.hookY.toFixed(2)} m`;
    if (loadRef.current) loadRef.current.textContent = s.loaded ? "8.6 t" : "0.0 t";
    if (lockRef.current) {
      lockRef.current.textContent = s.attached ? "HOOKED" : "FREE";
      lockRef.current.dataset.state = s.attached ? "locked" : "open";
    }
  });

  const start = stateAt(0);

  return (
    <section className="crane-sequence port-sequence" id="crane" ref={ref}>
      <div className="crane-sticky port-sticky">
        <div className="port-canvas" aria-hidden="true">
          <FramePlayer progress={p} active={active} onReady={markReady} />
        </div>
        <div className={`port-loading${ready ? " is-hidden" : ""}`} aria-hidden="true">
          <span className="port-loading-bar"><i /></span>
          <span>PREPARING THE SITE</span>
        </div>
        <p className="sr-only">
          A flat-top tower crane on a white concrete yard. Scrolling operates the crane while the camera follows the load: the crane
          carries the purple OCD (One-Click Deploy) container, already slung from its hook, slews round and lowers it onto a black container truck that then drives away.
        </p>

        <motion.div
          className="crane-hud"
          aria-hidden="true"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease }}
        >
          <div className="hud-head"><span>TC 01 · OCD YARD</span><b ref={statusRef} data-state="idle">STANDBY</b></div>
          <dl>
            <div><dt>SLEW</dt><dd ref={slewRef}>0.0°</dd></div>
            <div><dt>KATZE</dt><dd ref={trolleyRef}>{start.radius.toFixed(1)} m</dd></div>
            <div><dt>HOOK</dt><dd ref={hoistRef}>{start.hookY.toFixed(2)} m</dd></div>
            <div><dt>LOAD</dt><dd ref={loadRef}>0.0 t</dd></div>
            <div><dt>SLING</dt><dd ref={lockRef} data-state="open">FREE</dd></div>
          </dl>
          <div className="hud-foot">CONTAINER 20&apos; · ONE-CLICK DEPLOY</div>
        </motion.div>

        <div className="crane-copy" aria-live="off">
          <motion.div className="crane-caption" style={{ opacity: introOpacity, y: introY }}>
            <span className="eyebrow">00 / THE SITE</span>
            <h2>Where every stack <em>begins.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: liftOpacity, y: liftY }}>
            <span className="eyebrow">01 / THE LIFT</span>
            <h2>Lock on. <em>Lift off.</em></h2>
          </motion.div>
          <motion.div className="crane-caption" style={{ opacity: moveOpacity, y: moveY }}>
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
