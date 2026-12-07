"use client";

import { useEffect } from "react";
import { isEmptyProject } from "@/lib/project/serialize";
import { checkForSavedSession, persist } from "@/lib/project/session";
import { useProjectStore } from "@/store/project-store";
import { useSessionStore } from "@/store/session-store";
import { useStyleStore } from "@/store/style-store";
import { useTimelineStore } from "@/store/timeline-store";

const DEBOUNCE_MS = 800;

/** Mount once. Checks for a saved session, then autosaves edits to IndexedDB. */
export function SessionManager() {
  const phase = useSessionStore((s) => s.phase);

  useEffect(() => {
    void checkForSavedSession();
  }, []);

  // Autosave stays off until the person has answered the resume prompt,
  // so an empty editor never overwrites the saved session.
  useEffect(() => {
    if (phase !== "ready") return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      if (isEmptyProject()) return;
      useSessionStore.setState({ status: "saving" });
      const ok = await persist();
      useSessionStore.setState(
        ok ? { status: "saved", lastSavedAt: Date.now() } : { status: "error" },
      );
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, DEBOUNCE_MS);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        clearTimeout(timer);
        void run();
      }
    };

    const unsubs = [
      useProjectStore.subscribe(schedule),
      useStyleStore.subscribe(schedule),
      useTimelineStore.subscribe(schedule),
    ];
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(timer);
      unsubs.forEach((u) => u());
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [phase]);

  return null;
}
