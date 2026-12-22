"use client";

import { useEffect } from "react";

const BROWSER_BAR: Record<string, string> = { night: "#0d0524", violet: "#170740", torch: "#1d0a20" };

/**
 * The page is one surface without section borders. Whichever section crosses the middle
 * of the screen sets the colours, and globals.css fades between them.
 */
export function ToneController() {
  useEffect(() => {
    const root = document.documentElement;
    const bar = document.querySelector('meta[name="theme-color"]');
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const tone = (entry.target as HTMLElement).dataset.section ?? "night";
          root.dataset.tone = tone;
          bar?.setAttribute("content", BROWSER_BAR[tone]);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    document.querySelectorAll("[data-section]").forEach(section => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return null;
}
