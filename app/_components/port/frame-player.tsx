"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";

// Plays the path-traced crane sequence (public/port/{d,m}/NNNN.webp) in step with scroll.
// Frames load coarse-to-fine, so the sequence is scrubbable after a handful of requests and
// sharpens into every frame as the rest arrive. Drawing reads the nearest loaded frame.

export const FRAME_COUNT = 360;

type Props = {
  progress: MotionValue<number>;
  active: boolean;
  onReady: () => void;
};

const pad = (i: number) => String(i).padStart(4, "0");

// every 24th frame first, then halve the stride until all frames are queued
function loadOrder(n: number) {
  const seen = new Set<number>();
  const order: number[] = [];
  for (let stride = 24; stride >= 1; stride = Math.floor(stride / 2)) {
    for (let i = 0; i < n; i += stride) if (!seen.has(i)) { seen.add(i); order.push(i); }
    if (stride === 1) break;
  }
  if (!seen.has(n - 1)) order.push(n - 1);
  return order;
}

export default function FramePlayer({ progress, active, onReady }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const portrait = window.matchMedia("(max-aspect-ratio: 4/5)").matches;
    const set = portrait ? "m" : "d";
    const frames: (HTMLImageElement | null)[] = new Array(FRAME_COUNT).fill(null);
    let disposed = false;
    let readyFired = false;
    let drawn = -1;
    let shown = progress.get();
    let raf = 0;

    const nearestLoaded = (i: number) => {
      if (frames[i]) return i;
      for (let d = 1; d < FRAME_COUNT; d++) {
        if (i - d >= 0 && frames[i - d]) return i - d;
        if (i + d < FRAME_COUNT && frames[i + d]) return i + d;
      }
      return -1;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        drawn = -1;
      }
    };

    const draw = (i: number) => {
      const img = frames[i];
      if (!img) return;
      const cw = canvas.width, ch = canvas.height;
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight); // object-fit: cover
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      drawn = i;
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!activeRef.current) return;
      // ease toward the scroll position so a flick of the wheel glides instead of jumping
      shown += (progress.get() - shown) * 0.18;
      if (Math.abs(progress.get() - shown) < 1e-4) shown = progress.get();
      const target = Math.round(shown * (FRAME_COUNT - 1));
      const i = nearestLoaded(Math.min(FRAME_COUNT - 1, Math.max(0, target)));
      if (i >= 0 && i !== drawn) draw(i);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    raf = requestAnimationFrame(tick);

    // a few parallel requests, in coarse-to-fine order
    const queue = loadOrder(FRAME_COUNT);
    let next = 0;
    let loaded = 0;
    const pump = () => {
      if (disposed || next >= queue.length) return;
      const idx = queue[next++];
      const img = new Image();
      img.decoding = "async";
      img.src = `/port/${set}/${pad(idx)}.webp`;
      img.decode()
        .then(() => {
          if (disposed) return;
          frames[idx] = img;
          loaded++;
          drawn = -1;
          if (!readyFired && loaded >= Math.min(16, FRAME_COUNT)) {
            readyFired = true;
            readyRef.current();
          }
        })
        .catch(() => {})
        .finally(pump);
    };
    for (let k = 0; k < 6; k++) pump();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [progress]);

  return <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />;
}
