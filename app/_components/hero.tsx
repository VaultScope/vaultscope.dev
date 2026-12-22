"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import type { App } from "../_lib/catalog-source";
import { euro } from "../_lib/links";
import type { Pick } from "../_lib/picks";
import { AddressText } from "./address-text";
import { useBlockWorld } from "./world/use-block-world";

const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));

export function Hero({ apps, picks, from }: { apps: App[]; picks: Pick[]; from: number }) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("Live");
  const pick = picks[index];
  const { canvas, slot, world, state, still } = useBlockWorld(apps, {
    look: pick.kind === "game" ? "blocks" : "code",
    address: { name: pick.address },
    app: pick.app
  });
  const run = useRef(0);
  const touched = useRef(false);

  const deploy = async (next: number) => {
    const id = ++run.current;
    const stale = () => run.current !== id;
    const { address, app, kind, steps } = picks[next];
    const scene = world.current;
    setIndex(next);
    if (still) {
      scene?.setAddress({ name: address });
      scene?.show(kind === "game" ? "blocks" : "code");
      scene?.choose(app);
      return;
    }
    setStatus(steps[0]);
    await (scene ? scene.build(0, 0.4) : wait(200));
    if (stale()) return;
    const turns = picks[index].kind !== kind;
    scene?.setAddress({ name: address });
    scene?.choose(app);
    scene?.show(kind === "game" ? "blocks" : "code");
    await (scene ? scene.build(0.45, 1, turns ? 0.7 : 0.05) : wait(700));
    if (stale()) return;
    setStatus(steps[1]);
    await (scene ? scene.build(0.8, 0.8, 0.1) : wait(700));
    if (stale()) return;
    await (scene ? scene.build(1, 0.6) : wait(200));
    if (stale()) return;
    setStatus("Live");
    scene?.pulse();
  };

  // Shows the other side once, so nobody has to click to find out that games run here too.
  const latest = useRef(deploy);
  useEffect(() => void (latest.current = deploy));
  useEffect(() => {
    if (still) return;
    const game = picks.findIndex(item => item.kind === "game");
    const timer = window.setTimeout(() => {
      if (game >= 0 && !touched.current && !document.hidden && window.scrollY < window.innerHeight * 0.5) latest.current(game);
    }, 5200);
    return () => {
      window.clearTimeout(timer);
      run.current += 1;
    };
  }, [picks, still]);

  const group = (kind: Pick["kind"], label: string) => (
    <div className="picker" data-kind={kind} role="group" aria-label={`Try it with ${kind === "app" ? "an app" : "a game"}`}>
      <span className="picker-label" aria-hidden="true">{label}</span>
      {picks.map((item, position) => item.kind === kind && (
        <button
          key={item.key}
          type="button"
          aria-pressed={position === index}
          onClick={() => {
            touched.current = true;
            deploy(position);
          }}
        >
          {position === index && <motion.span className="picker-pill" layoutId={`picker-${kind}`} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <section className="hero" id="top" data-section="night" data-kind={pick.kind}>
      <canvas className="world" ref={canvas} data-state={state} aria-hidden="true" />
      <div className="shell">
        <div className="hero-top">
          <h1>Apps and game servers, live in one click.</h1>
          <div>
            <p className="lead">
              VaultScope One-Click Deploy runs open-source apps and game servers in Germany, each in its own container with its own address, from {euro(from)} a month.
            </p>
            <div className="actions">
              <a className="button" href={pick.href}>Deploy {pick.label}, {euro(pick.price)} a month</a>
              <a className="button button-quiet" href="#apps">See all {apps.length} apps</a>
            </div>
          </div>
        </div>

        <div className="world-slot" ref={slot}>
          <p className="sr-only">{pick.address}.vaultscope.dev</p>
          <AddressText name={pick.address} state={state} />
        </div>

        <div className="hero-controls">
          {group("app", "Apps")}
          {group("game", "Games")}
          <p className={`status${status === "Live" ? " is-live" : ""}`} role="status"><i aria-hidden="true" />{status}</p>
        </div>
      </div>
    </section>
  );
}
