import { create } from "zustand";

/** Fixed-size window of recent samples with cheap average / percentile. */
export class Ring {
  private buf: number[] = [];
  private i = 0;
  constructor(private size = 120) {}
  push(v: number) {
    if (this.buf.length < this.size) this.buf.push(v);
    else {
      this.buf[this.i] = v;
      this.i = (this.i + 1) % this.size;
    }
  }
  get count() {
    return this.buf.length;
  }
  avg() {
    return this.buf.length ? this.buf.reduce((a, b) => a + b, 0) / this.buf.length : 0;
  }
  percentile(p: number) {
    if (!this.buf.length) return 0;
    const s = [...this.buf].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
  }
  max() {
    return this.buf.length ? Math.max(...this.buf) : 0;
  }
  clear() {
    this.buf = [];
    this.i = 0;
  }
}

const previewMs = new Ring(120);
const frameGaps = new Ring(120);
let lastFrameAt = 0;
let longTasks = 0;
let longTaskMs = 0;
let lastExport: ExportMetric | null = null;

export interface ExportMetric {
  speedX: number;
  frames: number;
  rendered: number;
  skipped: number;
  wallMs: number;
  usedWorker: boolean;
}

/** Called by the preview after each draw with how long drawing took. */
export function recordPreviewFrame(drawMs: number, now = performance.now()) {
  previewMs.push(drawMs);
  if (lastFrameAt) frameGaps.push(now - lastFrameAt);
  lastFrameAt = now;
}
/** Forget the gap after a pause so idle time isn't counted as a slow frame. */
export function resetFrameClock() {
  lastFrameAt = 0;
}
export function recordExport(m: ExportMetric) {
  lastExport = m;
}

export interface MetricsSnapshot {
  drawAvgMs: number;
  drawP95Ms: number;
  fps: number;
  longTasks: number;
  longTaskMs: number;
  heapMb: number | null;
  heapLimitMb: number | null;
  lastExport: ExportMetric | null;
}

export function readMetrics(): MetricsSnapshot {
  const perf = performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } };
  const gap = frameGaps.avg();
  return {
    drawAvgMs: previewMs.avg(),
    drawP95Ms: previewMs.percentile(95),
    fps: gap > 0 ? 1000 / gap : 0,
    longTasks,
    longTaskMs,
    heapMb: perf.memory ? perf.memory.usedJSHeapSize / 1048576 : null,
    heapLimitMb: perf.memory ? perf.memory.jsHeapSizeLimit / 1048576 : null,
    lastExport,
  };
}

export const useMetricsStore = create<{ m: MetricsSnapshot }>(() => ({ m: readMetrics() }));

let started = false;
/** Start the once-a-second sampler and the long-task observer. Cheap enough to leave on. */
export function startMetrics() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        longTasks++;
        longTaskMs += e.duration;
      }
    }).observe({ entryTypes: ["longtask"] });
  } catch {
    /* not supported (Safari, Firefox) */
  }
  setInterval(() => {
    if (!document.hidden) useMetricsStore.setState({ m: readMetrics() });
  }, 1000);
}

export function resetMetrics() {
  previewMs.clear();
  frameGaps.clear();
  lastFrameAt = 0;
  longTasks = 0;
  longTaskMs = 0;
  lastExport = null;
}
