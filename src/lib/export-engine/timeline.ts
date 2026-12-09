/**
 * The frame grid: the one place that decides which frames exist and when each one starts.
 *
 * Everything downstream (renderer, encoder, muxer) takes its times from here, and nothing reads a clock,
 * so the same project always produces the same frames at the same timestamps.
 */

/** Broadcast rates are rational: 30000/1001, not 29.97. Using the exact fraction keeps long videos in sync. */
const NTSC: [number, number, number][] = [
  [23.976, 24000, 1001],
  [29.97, 30000, 1001],
  [59.94, 60000, 1001],
];

export function fpsFraction(fps: number): { num: number; den: number } {
  const hit = NTSC.find(([v]) => Math.abs(v - fps) < 0.005);
  return hit ? { num: hit[1], den: hit[2] } : { num: Math.round(fps), den: 1 };
}

export interface FrameGrid {
  /** exact frame rate as a fraction */
  num: number;
  den: number;
  fps: number;
  frameCount: number;
  /** presentation time of frame i in seconds: i / fps, computed from integers */
  time(i: number): number;
  /** presentation timestamp in whole microseconds, rounded once from the exact fraction (never accumulated) */
  startUs(i: number): number;
  /** frame i's duration in µs: the gap to the next frame's start, so durations always add up to the total */
  durationUs(i: number): number;
}

export function makeFrameGrid(durationSec: number, fps: number): FrameGrid {
  const { num, den } = fpsFraction(fps);
  // enough frames to cover the audio, without an extra one when the length is a whole number of frames
  const frameCount = Math.max(1, Math.ceil((durationSec * num) / den - 1e-6));
  const startUs = (i: number) => Math.round((i * den * 1e6) / num);
  return {
    num,
    den,
    fps: num / den,
    frameCount,
    time: (i) => (i * den) / num,
    startUs,
    durationUs: (i) => startUs(i + 1) - startUs(i),
  };
}

/** Whole-number keyframe spacing for a given interval in seconds. */
export const gopFrames = (fps: number, seconds = 2) => Math.max(1, Math.round(fps * seconds));

export type Smoothing = "auto" | "off" | 2 | 4 | 8;

/** How many moments inside each frame's exposure are averaged. More samples = softer motion, slower render. */
export function smoothingSamples(setting: Smoothing, fps: number): number {
  if (setting === "off") return 1;
  if (setting !== "auto") return setting;
  return fps <= 30.5 ? 4 : fps <= 60.5 ? 2 : 1; // slow frame rates need it most
}

/** Evenly spread frame indexes to check, always including the first and last. */
export function sampleIndexes(frameCount: number, count: number): number[] {
  if (frameCount <= count) return Array.from({ length: frameCount }, (_, i) => i);
  const out = new Set<number>([0, frameCount - 1]);
  for (let k = 1; out.size < count; k++) out.add(Math.min(frameCount - 1, Math.floor((k * frameCount) / (count - 1))));
  return [...out].sort((a, b) => a - b);
}
