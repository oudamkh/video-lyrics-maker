"use client";

import { useEffect } from "react";
import { installGlobalHandlers } from "@/lib/diagnostics";
import { isEmptyProject } from "@/lib/project/serialize";
import { bootstrapSession, persist } from "@/lib/project/session";
import { useProjectStore } from "@/store/project-store";
import { useSessionStore } from "@/store/session-store";
import { useStyleStore } from "@/store/style-store";
import { useTimelineStore } from "@/store/timeline-store";

const DEBOUNCE_MS = 800;
const RETRY_MS = 10_000;
const MAX_RETRIES = 3;

/** Mount once. Records uncaught errors, works out who may autosave, then autosaves edits to IndexedDB. */
export function SessionManager() {
  const phase = useSessionStore((s) => s.phase);
  const role = useSessionStore((s) => s.role);

  useEffect(() => {
    const uninstall = installGlobalHandlers();
    void bootstrapSession();
    return uninstall;
  }, []);

  // Autosave stays off until the person has answered the resume prompt (so an empty editor never
  // overwrites the saved session) and only runs in the tab that holds the editor role.
  useEffect(() => {
    if (phase !== "ready" || role !== "primary") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;

    const run = async () => {
      if (isEmptyProject()) return;
      useSessionStore.setState({ status: "saving" });
      const ok = await persist();
      useSessionStore.setState(ok ? { status: "saved", lastSavedAt: Date.now() } : { status: "error" });
      if (ok) {
        retries = 0;
      } else if (retries < MAX_RETRIES) {
        retries++; // storage can be briefly busy or full; try again without waiting for another edit
        clearTimeout(timer);
        timer = setTimeout(run, RETRY_MS);
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(run, DEBOUNCE_MS);
    };
    const flush = () => {
      clearTimeout(timer);
      void run();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };

    const unsubs = [
      useProjectStore.subscribe(schedule),
      useStyleStore.subscribe(schedule),
      useTimelineStore.subscribe(schedule),
    ];
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      unsubs.forEach((u) => u());
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [phase, role]);

  return null;
}
