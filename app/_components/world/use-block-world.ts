"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { App } from "../../_lib/catalog-source";
import { BlockWorld, type Address, type Look } from "./block-world";
import { catalogCode } from "./catalog-code";

/**
 * Puts a BlockWorld on a canvas and centres its address on `slot`.
 * `state` stays "off" without WebGL, and the page then shows the address as text.
 */
export function useBlockWorld(apps: App[], start: { look: Look; address: Address; app?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLSpanElement & HTMLDivElement>(null);
  const world = useRef<BlockWorld | null>(null);
  // What to show when the world is ready. The visitor may have picked something else by then.
  const wanted = useRef(start);
  useEffect(() => void (wanted.current = start));
  const [state, setState] = useState<"pending" | "on" | "off">("pending");
  const still = Boolean(useReducedMotion());

  useEffect(() => {
    const element = canvas.current;
    const box = slot.current;
    if (!element || !box) return;

    let current = true;
    const open = async () => {
      const font = getComputedStyle(document.documentElement).getPropertyValue("--font-code") || "monospace";
      // Words and buttons come first.
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
      if (!current) return;
      const created = await BlockWorld.create(element, box, catalogCode(apps), { still, look: wanted.current.look, font });
      if (!current) return created?.dispose();
      world.current = created;
      setState(created ? "on" : "off");
      if (!created) return;
      const { address, app, look } = wanted.current;
      created.setAddress(address);
      created.show(look);
      if (app !== undefined) created.choose(app);
      created.build(1, 1.5, 0.25).then(() => created.pulse());
    };
    const lost = (event: Event) => {
      event.preventDefault();
      setState("off");
    };
    // The second world on the page only starts when the visitor gets close to it.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        open();
      },
      { rootMargin: "300px" }
    );
    observer.observe(element);
    element.addEventListener("webglcontextlost", lost);
    return () => {
      current = false;
      observer.disconnect();
      element.removeEventListener("webglcontextlost", lost);
      world.current?.dispose();
      world.current = null;
    };
  }, [apps, still]);

  return { canvas, slot, world, state, still };
}
