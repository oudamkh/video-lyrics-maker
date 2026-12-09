import { renderFrame, type Layer } from "@/lib/render/frame";
import { DEFAULT_BACKGROUND } from "@/store/style-store";
import type { BitrateProfile } from "@/lib/export/formats";

export interface DeviceInfo {
  mobile: boolean;
  touch: boolean;
  /** GB, rounded down by the browser (Chromium only); null when unknown */
  memoryGb: number | null;
  cores: number;
}

export function deviceInfo(): DeviceInfo {
  if (typeof navigator === "undefined") return { mobile: false, touch: false, memoryGb: null, cores: 4 };
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } };
  const ua = nav.userAgent;
  const iPadOS = /Macintosh/.test(ua) && nav.maxTouchPoints > 1;
  return {
    mobile: nav.userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || iPadOS),
    touch: nav.maxTouchPoints > 0,
    memoryGb: nav.deviceMemory ?? null,
    cores: nav.hardwareConcurrency || 4,
  };
}

/** The biggest output we'll offer without a warning, by device. */
export function maxShortSide(d: DeviceInfo): number {
  if (d.mobile) return d.memoryGb !== null && d.memoryGb <= 2 ? 720 : 1080;
  if (d.memoryGb !== null && d.memoryGb <= 4) return 1440;
  return 2160;
}

export interface Preset {
  id: string;
  label: string;
  hint: string;
  shortSide: number;
  fps: number;
  profile: BitrateProfile;
}

export const PRESETS: Preset[] = [
  { id: "phone", label: "Phone", hint: "720p · 30 fps · small file, easy on weak devices", shortSide: 720, fps: 30, profile: "small" },
  { id: "balanced", label: "Balanced", hint: "1080p · 30 fps · good for most uploads", shortSide: 1080, fps: 30, profile: "balanced" },
  { id: "smooth", label: "Smooth", hint: "1080p · 60 fps · fastest motion", shortSide: 1080, fps: 60, profile: "balanced" },
  { id: "best", label: "Best", hint: "1440p · 30 fps · highest quality", shortSide: 1440, fps: 30, profile: "best" },
];

export function defaultPresetId(d: DeviceInfo): string {
  if (d.mobile || (d.memoryGb !== null && d.memoryGb <= 2)) return "phone";
  return "balanced";
}

export interface Benchmark {
  msPerFrame: number;
  /** frames per second this device can draw at that size, before encoding */
  fps: number;
}

/** Draws real frames at the chosen size to see how fast this device can render them. */
export async function benchmarkRender(layers: Layer[], width: number, height: number, budgetMs = 700): Promise<Benchmark> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { msPerFrame: Infinity, fps: 0 };

  const first = layers.flatMap((l) => l.lines).find((l) => l.start !== null && l.end !== null);
  const t0 = first ? (first.start as number) : 0;
  const sample: Layer[] = first ? layers : [{ lines: [{ id: "b", text: "Benchmark lyric line", start: 0, end: 4 }], style: layers[0]?.style ?? ({} as Layer["style"]) }];
  const bg = { ...DEFAULT_BACKGROUND, url: null, file: null, fileName: null };

  let n = 0;
  const start = performance.now();
  while (performance.now() - start < budgetMs || n < 5) {
    // vary t so word-by-word highlighting does real work every frame
    renderFrame(ctx, width, height, { t: t0 + (n % 60) / 30, layers: sample, background: bg, source: null });
    n++;
    if (n % 5 === 0) await new Promise((r) => setTimeout(r, 0)); // let the page breathe
  }
  const ms = (performance.now() - start) / n;
  return { msPerFrame: ms, fps: 1000 / ms };
}
