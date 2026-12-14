"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Back-office route change (design §8.2): focus the page `h1` (tabindex -1) so a
 * screen reader announces the new page, and reset the scroll container to the top.
 * Skipped on first paint so `?new=1` autofocus still wins.
 */
export function FocusMain() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const main = document.getElementById("main");
    const h1 = main?.querySelector<HTMLElement>("h1");
    if (main) main.scrollTop = 0;
    if (!h1) return;
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
