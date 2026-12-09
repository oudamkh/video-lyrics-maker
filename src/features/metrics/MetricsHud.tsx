"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { deviceInfo } from "@/lib/device";
import { diagnosticsReport } from "@/lib/diagnostics";
import { useHistoryStore } from "@/lib/history";
import { useMetricsStore } from "@/lib/metrics";
import { useQueueStore } from "@/lib/queue/queue";
import { useProjectStore } from "@/store/project-store";
import { useUiStore } from "@/store/ui-store";

const ms = (v: number) => (v ? `${v.toFixed(1)} ms` : "–");

export function MetricsHud() {
  const open = useUiStore((s) => s.metricsOpen);
  const toggle = useUiStore((s) => s.toggleMetrics);
  const m = useMetricsStore((s) => s.m);
  const undoSteps = useHistoryStore((s) => s.past.length);
  const jobs = useQueueStore((s) => s.jobs);
  const tracks = useProjectStore((s) => s.tracks);
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const lines = tracks.reduce((n, t) => n + t.lines.length, 0);
  const d = deviceInfo();
  const e = m.lastExport;
  const slow = m.drawP95Ms > 12;

  async function copy() {
    const text = diagnosticsReport({
      device: d,
      metrics: { ...m, lastExport: e },
      project: { tracks: tracks.length, lines, undoSteps },
      queue: jobs.map((j) => ({ status: j.status, engine: j.settings.engine, size: `${j.width}x${j.height}`, fps: j.settings.fps, error: j.error, code: j.errorCode })),
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* clipboard blocked */
    }
  }

  const row = (k: string, v: string, warn = false) => (
    <div className="flex justify-between gap-3">
      <dt className="text-mute">{k}</dt>
      <dd className={`tnum ${warn ? "text-stage" : ""}`}>{v}</dd>
    </div>
  );

  return (
    <aside
      aria-label="Performance"
      className="fixed bottom-3 left-3 z-50 w-72 max-w-[calc(100vw-1.5rem)] space-y-2 rounded-xl border border-line bg-ink/95 p-3 text-xs shadow-xl backdrop-blur"
    >
      <div className="flex items-center">
        <h2 className="mr-auto text-sm font-semibold">Performance</h2>
        <button type="button" onClick={toggle} aria-label="Close performance panel" className="rounded p-1.5 text-mute hover:bg-raised hover:text-text">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <dl className="space-y-1">
        {row("Preview draw", `${ms(m.drawAvgMs)} avg · ${ms(m.drawP95Ms)} p95`, slow)}
        {row("Preview rate", m.fps ? `${Math.round(m.fps)} fps` : "idle")}
        {row("Long tasks", m.longTasks ? `${m.longTasks} (${Math.round(m.longTaskMs)} ms)` : "none")}
        {row("Memory", m.heapMb !== null ? `${Math.round(m.heapMb)} / ${Math.round(m.heapLimitMb ?? 0)} MB` : "not reported here")}
        {row("Project", `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"} · ${lines} lines · ${undoSteps} undo steps`)}
        {row("Device", `${d.mobile ? "mobile" : "desktop"} · ${d.cores} cores${d.memoryGb ? ` · ${d.memoryGb} GB` : ""}`)}
        {e
          ? row("Last export", e.usedWorker ? `${e.speedX.toFixed(1)}× real time · ${e.skipped}/${e.frames} frames reused` : "real-time recorder")
          : row("Last export", "none yet")}
      </dl>
      {slow && <p className="text-stage">Drawing is slow. Lower the preview's workload with a simpler style or a smaller window.</p>}
      <button type="button" onClick={() => void copy()} className="min-h-9 rounded-md border border-line px-3 py-1.5 hover:bg-raised">
        {copied ? "Copied" : "Copy diagnostics"}
      </button>
    </aside>
  );
}
