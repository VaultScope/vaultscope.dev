"use client";

import { useEffect, useState, type PointerEvent } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform
} from "motion/react";

type Result = { image: string; tag: string; summary: string; license: string; arch: string };

// Illustrative content for the concept preview. Licenses match the upstream projects.
const SEARCHES: { query: string; filter: string; results: Result[] }[] = [
  {
    query: "database",
    filter: "Databases",
    results: [
      { image: "postgres", tag: "17-alpine", summary: "Relational database", license: "PostgreSQL", arch: "amd64 · arm64" },
      { image: "mariadb", tag: "11.4", summary: "MySQL-compatible relational database", license: "GPL-2.0", arch: "amd64 · arm64" },
      { image: "valkey/valkey", tag: "8-alpine", summary: "In-memory key-value store", license: "BSD-3-Clause", arch: "amd64 · arm64" }
    ]
  },
  {
    query: "reverse proxy",
    filter: "Web",
    results: [
      { image: "nginx", tag: "1.27-alpine", summary: "Web server and reverse proxy", license: "BSD-2-Clause", arch: "amd64 · arm64" },
      { image: "caddy", tag: "2.8", summary: "Web server with automatic HTTPS", license: "Apache-2.0", arch: "amd64 · arm64" },
      { image: "traefik", tag: "v3.1", summary: "Cloud-native edge router", license: "MIT", arch: "amd64 · arm64" }
    ]
  },
  {
    query: "monitoring",
    filter: "Monitoring",
    results: [
      { image: "grafana/grafana-oss", tag: "11.2", summary: "Dashboards and visualisation", license: "AGPL-3.0", arch: "amd64 · arm64" },
      { image: "prom/prometheus", tag: "v2.54", summary: "Metrics and alerting toolkit", license: "Apache-2.0", arch: "amd64 · arm64" },
      { image: "louislam/uptime-kuma", tag: "1", summary: "Self-hosted uptime monitoring", license: "MIT", arch: "amd64 · arm64" }
    ]
  }
];

const FILTERS = ["All", "Databases", "Web", "Monitoring"];
const ICON_TINTS = ["#8f6ad8", "#5f8fd6", "#d69a5f", "#5fbf9a", "#c86a9a"];
const ease = [0.22, 1, 0.36, 1] as const;

type Phase = "typing" | "showing" | "deleting";

export function HeroPreview() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [phase, setPhase] = useState<Phase>("typing");

  useEffect(() => {
    if (reduce) return;
    const query = SEARCHES[index].query;
    let timer: number;
    if (phase === "typing") {
      timer = typed.length < query.length
        ? window.setTimeout(() => setTyped(query.slice(0, typed.length + 1)), 70 + Math.random() * 60)
        : window.setTimeout(() => setPhase("showing"), 320);
    } else if (phase === "showing") {
      timer = window.setTimeout(() => setPhase("deleting"), 3800);
    } else {
      timer = typed.length > 0
        ? window.setTimeout(() => setTyped(typed.slice(0, -1)), 32)
        : window.setTimeout(() => {
            setIndex(i => (i + 1) % SEARCHES.length);
            setPhase("typing");
          }, 260);
    }
    return () => window.clearTimeout(timer);
  }, [typed, phase, index, reduce]);

  const search = SEARCHES[index];
  const shownQuery = reduce ? search.query : typed;
  const showResults = reduce || phase === "showing";

  // Gentle 3D tilt that follows the pointer.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [7, -7]), { stiffness: 140, damping: 18 });
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-9, 9]), { stiffness: 140, damping: 18 });
  const glareX = useTransform(px, [-0.5, 0.5], ["15%", "85%"]);

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width - 0.5);
    py.set((event.clientY - rect.top) / rect.height - 0.5);
  };
  const onLeave = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <motion.div
      className="preview-stage"
      initial={reduce ? false : { opacity: 0, y: 48, rotateX: 14 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: 1.3, delay: 0.55, ease }}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div className="preview-glow" aria-hidden="true" />
      <motion.div
        className="preview-card"
        style={reduce ? undefined : { rotateX, rotateY }}
        aria-label="Concept preview of the OCD container search"
        role="img"
      >
        <motion.div className="preview-glare" style={{ left: glareX }} aria-hidden="true" />
        <div className="preview-chrome" aria-hidden="true">
          <span className="dots"><i /><i /><i /></span>
          <span className="preview-url"><svg viewBox="0 0 12 12" width="9" height="9"><path d="M3 5V4a3 3 0 0 1 6 0v1h.5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 1 .5-.5Zm1 0h4V4a2 2 0 0 0-4 0Z" fill="currentColor" /></svg>ocd.vaultscope.dev</span>
          <span className="preview-badge">Concept</span>
        </div>

        <div className="preview-body" aria-hidden="true">
          <div className="preview-search">
            <svg viewBox="0 0 20 20" width="15" height="15"><path d="M8.5 3a5.5 5.5 0 0 1 4.38 8.83l3.65 3.64-1.06 1.06-3.64-3.65A5.5 5.5 0 1 1 8.5 3Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" fill="currentColor" /></svg>
            <span className="preview-query">
              {shownQuery || <span className="placeholder">Search images, tools, stacks…</span>}
              <span className="caret" />
            </span>
            <kbd>/</kbd>
          </div>

          <div className="preview-filters">
            {FILTERS.map(filter => {
              const active = filter === search.filter;
              return (
                <span key={filter} className={active ? "is-active" : undefined}>
                  {active && <motion.span layoutId="filter-pill" className="filter-pill" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                  <span className="filter-label">{filter}</span>
                </span>
              );
            })}
          </div>

          <div className="preview-results">
            <AnimatePresence mode="wait" initial={false}>
              {showResults ? (
                <motion.ul key={`results-${index}`} initial="hidden" animate="visible" exit="exit">
                  {search.results.map((result, i) => (
                    <motion.li
                      key={result.image}
                      variants={{
                        hidden: { opacity: 0, y: 14, filter: "blur(4px)" },
                        visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.55, delay: i * 0.09, ease } },
                        exit: { opacity: 0, y: -8, transition: { duration: 0.18 } }
                      }}
                    >
                      <span className="result-icon" style={{ background: ICON_TINTS[(index * 3 + i) % ICON_TINTS.length] }}>
                        {result.image.split("/").pop()!.charAt(0).toUpperCase()}
                      </span>
                      <span className="result-main">
                        <strong>{result.image}<em>:{result.tag}</em></strong>
                        <span>{result.summary}</span>
                      </span>
                      <span className="result-meta">
                        <span className="license">{result.license}</span>
                        <span className="arch">{result.arch}</span>
                      </span>
                    </motion.li>
                  ))}
                </motion.ul>
              ) : (
                <motion.ul key="skeleton" className="is-skeleton" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                  {[0, 1, 2].map(i => (
                    <li key={i}>
                      <span className="result-icon sk" />
                      <span className="result-main"><i className="sk" style={{ width: `${54 - i * 8}%` }} /><i className="sk" style={{ width: `${72 - i * 10}%` }} /></span>
                      <span className="result-meta"><i className="sk" /></span>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>

          <div className="preview-footer">
            <span>{showResults ? `${search.results.length} matches` : "Searching…"}</span>
            <span>Illustrative data</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
