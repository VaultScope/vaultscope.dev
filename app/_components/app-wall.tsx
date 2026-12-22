"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { App, Plan } from "../_lib/catalog-source";
import { deployApp, euro, links } from "../_lib/links";
import { Reveal } from "./reveal";
import { appTokens } from "./world/catalog-code";

const SPRING = { type: "spring", stiffness: 380, damping: 36 } as const;

/** "codeberg.org/forgejo/forgejo" */
const readable = (url: string) => url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "");

export function AppWall({ apps, plans }: { apps: App[]; plans: Plan[] }) {
  const categories = useMemo(() => [...new Set(apps.map(app => app.category))].sort(), [apps]);
  const [category, setCategory] = useState<string | null>(null);
  const [slug, setSlug] = useState(() => (apps.find(app => app.slug === "forgejo") ?? apps[0]).slug);

  const app = apps.find(entry => entry.slug === slug) ?? apps[0];
  const plan = plans.find(entry => entry.key === app.tier) ?? plans[0];

  const filter = (next: string | null) => {
    setCategory(next);
    if (next && app.category !== next) setSlug(apps.find(entry => entry.category === next)?.slug ?? slug);
  };

  return (
    <section className="section" id="apps" data-section="violet" aria-labelledby="apps-title">
      <div className="shell">
        <Reveal id="apps-title">{apps.length} apps, ready to run.</Reveal>

        <div className="filters" role="group" aria-label="Filter by category">
          {[null, ...categories].map(item => (
            <button key={item ?? "all"} type="button" aria-pressed={category === item} onClick={() => filter(item)}>
              {category === item && <motion.span className="filter-pill" layoutId="filter-pill" transition={SPRING} />}
              <span>{item ?? "All"}</span>
            </button>
          ))}
        </div>

        <div className="wall-layout">
          <ul className="wall">
            {apps.map(entry => {
              const selected = entry.slug === app.slug;
              return (
                <li key={entry.slug} data-dim={category !== null && entry.category !== category}>
                  <button type="button" aria-pressed={selected} onClick={() => setSlug(entry.slug)}>
                    {selected && <motion.span className="wall-pill" layoutId="wall-pill" transition={SPRING} />}
                    <span>{entry.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="app-card" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={app.slug} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
                <h3>{app.name}</h3>
                <p>{app.description}</p>
                <pre className="app-json" aria-hidden="true">
                  <code>
                    {appTokens(app).map((line, row) => (
                      <span key={row}>{line.map(([text, tint], part) => <i key={part} data-tint={tint}>{text}</i>)}{"\n"}</span>
                    ))}
                  </code>
                </pre>
                <dl>
                  <div><dt>Smallest plan</dt><dd>{plan.name}, {euro(plan.price)} a month</dd></div>
                  <div><dt>Licence</dt><dd>{app.licence}</dd></div>
                  {app.source && <div><dt>Source code</dt><dd><a href={app.source}>{readable(app.source)}</a></dd></div>}
                </dl>
                <a className="button" href={deployApp(app.id)}>Deploy {app.name}</a>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <p className="lead muted wall-note">
          Each app is tested on the smallest plan it’s offered with. Is something missing? <a className="link" href={links.discord}>Suggest an app on Discord</a>
        </p>
      </div>
    </section>
  );
}
