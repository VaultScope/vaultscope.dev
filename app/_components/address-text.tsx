"use client";

import { motion } from "motion/react";
import { useFitLine } from "./use-fit-line";

const DOMAIN = ".vaultscope.dev";

/** The address as type. Shown until the block world runs, and instead of it without WebGL. */
export function AddressText({ name, state, dim = false }: { name: string; state: "pending" | "on" | "off"; dim?: boolean }) {
  // Close to the measured widths, so the address also fits before and without JavaScript.
  const extra = Math.max(0, name.length - 3);
  const line = useFitLine<HTMLSpanElement>(name + DOMAIN, 0.083, Math.max(50, 118 - extra * 5.2));
  const top = useFitLine<HTMLSpanElement>(name, 0.3, Math.max(50, 150 - extra * 14.4));
  const bottom = useFitLine<HTMLSpanElement>(DOMAIN, 0.115, 100);
  const first = <span className={dim ? "is-placeholder" : undefined}>{name}</span>;
  return (
    <span className="address-text" data-state={state} aria-hidden="true">
      <span className="address-row address-row-wide" ref={line.container}>
        <motion.span className="fit" style={line.style}>{first}{DOMAIN}</motion.span>
      </span>
      <span className="address-row-tall">
        <span className="address-row" ref={top.container}><motion.span className="fit" style={top.style}>{first}</motion.span></span>
        <span className="address-row" ref={bottom.container}><motion.span className="fit" style={bottom.style}>{DOMAIN}</motion.span></span>
      </span>
    </span>
  );
}
