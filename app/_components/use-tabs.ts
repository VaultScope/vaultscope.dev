"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

/** Selection, arrow keys and ARIA attributes for a row of tabs with one panel. */
export function useTabs(count: number, start = 0) {
  const [active, setActive] = useState(start);
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowRight: active + 1, ArrowDown: active + 1, ArrowLeft: active - 1, ArrowUp: active - 1, Home: 0, End: count - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (moves[event.key] + count) % count;
    setActive(next);
    tabs.current[next]?.focus();
  };

  const tab = (index: number) => ({
    ref: (element: HTMLButtonElement | null) => void (tabs.current[index] = element),
    type: "button" as const,
    role: "tab",
    id: `${id}-tab-${index}`,
    "aria-selected": index === active,
    "aria-controls": `${id}-panel`,
    tabIndex: index === active ? 0 : -1,
    onClick: () => setActive(index),
    onKeyDown
  });
  const panel = { role: "tabpanel", id: `${id}-panel`, "aria-labelledby": `${id}-tab-${active}` };

  return { active, setActive, tab, panel };
}
