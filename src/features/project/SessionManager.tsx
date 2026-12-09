"use client";

import { useEffect } from "react";
import { detectCrash, HEARTBEAT_MS, startHeartbeat } from "@/lib/crash";
import { installGlobalErrorHandlers } from "@/lib/diagnostics";
import { startMetrics } from "@/lib/metrics";
import { restoreQueue } from "@/lib/queue/queue";
import { installWatermarkPersistence, loadWatermarkPrefs } from "@/lib/watermark-prefs";
import { useWatermarkStore } from "@/store/watermark-store";
import { installHistory } from "@/lib/history";
import { installTrackSync } from "@/lib/tracks-sync";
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
    installGlobalErrorHandlers();
    // Did the last session die? (checked before this tab writes its own heartbeat)
    const report = detectCrash(window.localStorage);
    if (report.crashed) useSessionStore.setState({ crashedBefore: true });
    const hb = startHeartbeat(window.localStorage, crypto.randomUUID());
    const beat = setInterval(hb.beat, HEARTBEAT_MS);
    const close = () => hb.close();
    window.addEventListener("pagehide", close);
    installTrackSync();
    installHistory();
    startMetrics();
    installWatermarkPersistence();
    void loadWatermarkPrefs().then(checkForSavedSession);
    void restoreQueue();
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", close);
      hb.close();
    };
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
      useWatermarkStore.subscribe(schedule),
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
