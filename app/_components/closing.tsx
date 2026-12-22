"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { App } from "../_lib/catalog-source";
import { links } from "../_lib/links";
import { AddressText } from "./address-text";
import { Reveal } from "./reveal";
import type { Address, Look } from "./world/block-world";
import { useBlockWorld } from "./world/use-block-world";

const PLACEHOLDER = "your-idea";
const KINDS: { look: Look; label: string }[] = [
  { look: "code", label: "App" },
  { look: "blocks", label: "Game server" }
];

/** Keeps what the dashboard accepts: up to 48 letters, digits and hyphens. */
const clean = (value: string) => value.toLowerCase().replace(/[\s_.]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-").replace(/^-/, "").slice(0, 48);

const addressOf = (name: string): Address => (name ? { name, caret: true } : { name: PLACEHOLDER, dim: true, caret: true });

export function Closing({ apps }: { apps: App[] }) {
  const [name, setName] = useState("");
  const [look, setLook] = useState<Look>("blocks");
  const { canvas, slot, world, state } = useBlockWorld(apps, { look, address: addressOf(name) });

  const type = (value: string) => {
    const next = clean(value);
    if (next === name) return;
    setName(next);
    const scene = world.current;
    scene?.setAddress(addressOf(next), true);
    scene?.rebuild(0.45);
  };

  return (
    <section className="section closing" data-section="night" data-kind={look === "blocks" ? "game" : "app"} aria-labelledby="closing-title">
      <canvas className="world" ref={canvas} data-state={state} aria-hidden="true" />
      <div className="shell">
        <Reveal id="closing-title">What will you call yours?</Reveal>
        <label className="closing-name">
          <span>Type a name</span>
          <span className="world-slot" ref={slot}><AddressText name={name || PLACEHOLDER} state={state} dim={!name} /></span>
          <input
            type="text"
            value={name}
            onChange={event => type(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
          />
        </label>
        <div className="closing-foot">
          <div className="picker" data-kind={look === "blocks" ? "game" : "app"} role="group" aria-label="What is it for?">
            {KINDS.map(kind => (
              <button
                key={kind.look}
                type="button"
                aria-pressed={look === kind.look}
                onClick={() => {
                  setLook(kind.look);
                  world.current?.show(kind.look);
                }}
              >
                {look === kind.look && <motion.span className="picker-pill" layoutId="closing-pill" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                <span>{kind.label}</span>
              </button>
            ))}
          </div>
          <p className="muted">Once it runs, you can give it this address in the dashboard, as long as nobody else has it.</p>
          <a className="button" href={look === "blocks" ? links.orderGame : links.deploy}>{look === "blocks" ? "Order a game server" : "Deploy an app"}</a>
        </div>
      </div>
    </section>
  );
}
