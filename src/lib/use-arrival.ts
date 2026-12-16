"use client";
import { useEffect, useLayoutEffect, useRef } from "react";

const board = (path: string) => /^\/tasks(\/|$)/.test(path);

/**
 * The workspace stays mounted between screens, so the router no longer resets
 * the scroll position or keyboard focus on arrival. Back and Forward keep the
 * browser's own position, and opening a task leaves the board where it was.
 */
export function useArrival(path: string) {
  const previous = useRef(path);
  const restored = useRef<string | null>(null);
  useEffect(() => {
    const note = () => {
      restored.current = window.location.pathname;
    };
    window.addEventListener("popstate", note);
    return () => window.removeEventListener("popstate", note);
  }, []);
  useLayoutEffect(() => {
    const from = previous.current;
    if (from === path) return;
    previous.current = path;
    const returning = restored.current === path;
    restored.current = null;
    if (board(from) && board(path)) return;
    const content = document.getElementById("workspace-content");
    if (!returning && !window.location.hash) {
      window.scrollTo(0, 0);
      content?.scrollTo(0, 0);
    }
    // The link that was pressed has gone with the previous screen.
    if (document.activeElement === document.body)
      content?.focus({ preventScroll: true });
  }, [path]);
}
