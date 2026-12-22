"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { links } from "../_lib/links";
import { Mark } from "./logo";

const ITEMS = [
  { label: "Apps", href: "#apps" },
  { label: "Game servers", href: "#games" },
  { label: "Prices", href: "#prices" },
  { label: "API and AI", href: "#control" },
  { label: "Docs", href: links.docs }
];

export function Nav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const wide = window.matchMedia("(min-width: 900px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  return (
    <header className={`nav${open ? " is-open" : ""}`}>
      <div className="shell nav-row">
        <a className="brand" href="#top" aria-label="VaultScope One-Click Deploy, back to top" onClick={() => setOpen(false)}>
          <Mark className="brand-mark" />
          <span>One-Click Deploy</span>
        </a>
        <nav className="nav-links" aria-label="Main">
          {ITEMS.map(item => <a key={item.label} href={item.href}>{item.label}</a>)}
        </nav>
        <div className="nav-end">
          <a className="nav-sign-in" href={links.signIn}>Sign in</a>
          <a className="button button-small" href={links.deploy}>Deploy an app</a>
          <button className="nav-toggle" type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(value => !value)}>
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="menu"
            className="menu"
            aria-label="Main"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: 0.45, ease: [0.3, 0, 0.1, 1] }}
          >
            {[...ITEMS, { label: "Sign in", href: links.signIn }].map(item => (
              <a key={item.label} href={item.href} onClick={() => setOpen(false)}>{item.label}</a>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
