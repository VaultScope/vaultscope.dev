"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ReactLenis, type LenisRef } from "lenis/react";
import { cancelFrame, frame, MotionConfig, useReducedMotion } from "motion/react";

/** Smooth scrolling, driven by Motion's frame loop so both stay in step. */
export function Providers({ children }: { children: ReactNode }) {
  const lenisRef = useRef<LenisRef>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const update = ({ timestamp }: { timestamp: number }) => lenisRef.current?.lenis?.raf(timestamp);
    frame.setup(update, true);
    return () => cancelFrame(update);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <ReactLenis root ref={lenisRef} options={{ autoRaf: false, anchors: true, lerp: 0.11, smoothWheel: !reduce, syncTouch: false }}>
        {children}
      </ReactLenis>
    </MotionConfig>
  );
}
