"use client";

import { useLayoutEffect, useRef } from "react";
import { useMotionTemplate, useReducedMotion, useSpring } from "motion/react";

const NARROW = 50;
const WIDE = 150;
const SPRING = { stiffness: 320, damping: 34, mass: 0.7 };

type Fit = { width: number; size: number };

/** Finds the letter width that makes `text` fill `space`. Shrinks the type only when the narrowest letters are still too wide. */
function solve(probe: HTMLElement, text: string, space: number, size: number): Fit {
  probe.textContent = text;
  probe.style.fontSize = `${size}px`;
  const measure = (width: number) => {
    probe.style.fontVariationSettings = `"wdth" ${width}`;
    return probe.getBoundingClientRect().width;
  };
  if (measure(WIDE) <= space) return { width: WIDE, size };
  const narrowest = measure(NARROW);
  if (narrowest >= space) return { width: NARROW, size: (size * space) / narrowest };
  let low = NARROW;
  let high = WIDE;
  for (let step = 0; step < 9; step++) {
    const middle = (low + high) / 2;
    if (measure(middle) > space) high = middle;
    else low = middle;
  }
  return { width: low, size };
}

/**
 * Makes one line of display type always fill its container.
 * `scale` is the font size as a share of the container's width. `initial` is the letter width
 * for the text rendered on the server, so nothing moves when the page becomes interactive.
 */
export function useFitLine<T extends HTMLElement>(text: string, scale: number, initial: number) {
  const container = useRef<T>(null);
  const reduce = useReducedMotion();
  const width = useSpring(initial, SPRING);
  const shrink = useSpring(1, SPRING);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    const probe = document.createElement("span");
    probe.className = "fit-probe";
    probe.setAttribute("aria-hidden", "true");
    element.append(probe);

    const fit = (instant: boolean) => {
      const space = element.clientWidth;
      if (space === 0) return;
      const size = space * scale;
      const next = solve(probe, text, space, size);
      if (instant) {
        width.jump(next.width);
        shrink.jump(next.size / size);
      } else {
        width.set(next.width);
        shrink.set(next.size / size);
      }
    };

    fit(Boolean(reduce));
    let current = true;
    document.fonts.ready.then(() => current && fit(Boolean(reduce)));
    let known = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === known) return;
      known = element.clientWidth;
      fit(true);
    });
    observer.observe(element);
    return () => {
      current = false;
      observer.disconnect();
      probe.remove();
    };
  }, [text, scale, reduce, width, shrink]);

  const fontVariationSettings = useMotionTemplate`"wdth" ${width}`;
  const fontSize = useMotionTemplate`calc(${scale * 100}cqw * ${shrink})`;
  return { container, style: { fontVariationSettings, fontSize } };
}
