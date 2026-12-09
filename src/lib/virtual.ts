/** Windowing for the timeline: only what's near the viewport is rendered. */
export const OVERSCAN_PX = 600;
/** Window edges snap to this grid so scrolling doesn't re-render on every pixel. */
export const BUCKET_PX = 256;

export function visibleWindow(scrollLeft: number, viewWidth: number, totalWidth: number) {
  const from = Math.max(0, Math.floor((scrollLeft - OVERSCAN_PX) / BUCKET_PX) * BUCKET_PX);
  const to = Math.min(totalWidth, Math.ceil((scrollLeft + viewWidth + OVERSCAN_PX) / BUCKET_PX) * BUCKET_PX);
  return { from, to };
}

interface Timed {
  id: string;
  start: number | null;
  end: number | null;
}

/** Timed lines that overlap [fromPx, toPx]. `keepId` stays mounted even off-screen (focus, drag in progress). */
export function visibleLines<T extends Timed>(lines: T[], pps: number, fromPx: number, toPx: number, keepId?: string | null): T[] {
  const out: T[] = [];
  for (const l of lines) {
    if (l.start === null || l.end === null) continue;
    if (l.id === keepId || (l.end * pps >= fromPx && l.start * pps <= toPx)) out.push(l);
  }
  return out;
}

/** Ruler tick times (seconds) inside a window. */
export function tickTimes(step: number, fromSec: number, toSec: number): number[] {
  const out: number[] = [];
  for (let t = Math.max(0, Math.floor(fromSec / step) * step); t <= toSec; t += step) out.push(t);
  return out;
}
