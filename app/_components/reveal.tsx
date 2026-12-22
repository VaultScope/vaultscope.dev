"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Marks an element the first time it is scrolled into view, so globals.css can stretch it out.
 * It is only held back once the page is running and while it is still below the screen,
 * so everything is there without JavaScript.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    element.dataset.reveal = "waiting";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.reveal = "shown";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -18% 0px" }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, []);

  return ref;
}

export function Reveal({ children, id }: { children: ReactNode; id?: string }) {
  const ref = useReveal<HTMLHeadingElement>();
  return <h2 id={id} ref={ref}>{children}</h2>;
}
