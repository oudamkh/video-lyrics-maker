"use client";

import { useEffect } from "react";
import { runShortcut } from "@/lib/shortcut-actions";
import { isTypingTarget, matchShortcut } from "@/lib/shortcuts";
import { useProjectStore } from "@/store/project-store";

const isActivatable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "BUTTON" || el.tagName === "A" || el.getAttribute?.("role") === "button");
};
const handlesOwnArrows = (t: EventTarget | null) => {
  const el = t as HTMLInputElement | null;
  return !!el && ((el.tagName === "INPUT" && el.type === "range") || el.tagName === "SELECT");
};

/** One global key handler. Widgets that handle a key themselves call preventDefault, which this respects. */
export function useShortcuts() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      // While a dialog is open the page behind it shouldn't react.
      if (document.querySelector("dialog[open]")) return;

      const id = matchShortcut(e, { mode: useProjectStore.getState().mode, typing: isTypingTarget(e.target) });
      if (!id) return;
      if (id === "playPause" && isActivatable(e.target)) return; // Space already presses a focused button
      if (/^(seek|toStart|toEnd)/.test(id) && handlesOwnArrows(e.target)) return;

      e.preventDefault();
      runShortcut(id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
