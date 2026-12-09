import type { AspectKey } from "@/types/style";

export type ContainerFormat = "webm" | "mp4";

export interface FormatSupport {
  format: ContainerFormat;
  mime: string;
  label: string;
}

/** Best codec first. The first one this browser's MediaRecorder accepts wins. */
const CANDIDATES: Record<ContainerFormat, { mime: string; label: string }[]> = {
  webm: [
    { mime: "video/webm;codecs=vp9,opus", label: "WebM (VP9 + Opus)" },
    { mime: "video/webm;codecs=vp8,opus", label: "WebM (VP8 + Opus)" },
    { mime: "video/webm", label: "WebM" },
  ],
  mp4: [
    { mime: "video/mp4;codecs=avc1.640028,mp4a.40.2", label: "MP4 (H.264 + AAC)" },
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", label: "MP4 (H.264 + AAC)" },
    { mime: "video/mp4;codecs=avc1,mp4a.40.2", label: "MP4 (H.264 + AAC)" },
    { mime: "video/mp4", label: "MP4" },
  ],
};

export function exportSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype
  );
}

export function supportedFormats(): FormatSupport[] {
  if (!exportSupported()) return [];
  const out: FormatSupport[] = [];
  for (const format of ["webm", "mp4"] as const) {
    const hit = CANDIDATES[format].find((c) => MediaRecorder.isTypeSupported(c.mime));
    if (hit) out.push({ format, ...hit });
  }
  return out;
}

const even = (n: number) => Math.round(n / 2) * 2;

/** Output size for a video shape, where `shortSide` is 720 or 1080. Encoders want even numbers. */
export function exportSize(aspect: AspectKey, shortSide: number): { width: number; height: number } {
  if (aspect === "16:9") return { width: even((shortSide * 16) / 9), height: shortSide };
  if (aspect === "9:16") return { width: shortSide, height: even((shortSide * 16) / 9) };
  return { width: shortSide, height: shortSide };
}

// ---- quality presets ---------------------------------------------------------------------------

/** `shortSide` is the shorter edge in px, so 16:9 gives 1280×720, 1920×1080, 2560×1440, 3840×2160. */
export const QUALITIES = [
  { shortSide: 720, label: "HD · 720p", bpp: 0.18 },
  { shortSide: 1080, label: "Full HD · 1080p", bpp: 0.16 },
  { shortSide: 1440, label: "2K · 1440p", bpp: 0.13 },
  { shortSide: 2160, label: "4K · 2160p", bpp: 0.1 },
] as const;

export const FPS_OPTIONS = [25, 30, 60] as const;

export type AudioQuality = "original" | "high" | "standard";
export const AUDIO_BITRATE: Record<AudioQuality, number> = {
  original: 320_000,
  high: 192_000,
  standard: 128_000,
};

/**
 * Lyric videos are mostly still frames, which encoders squeeze very well. With a colour or image
 * background the target can be much lower than for moving footage at the same visual quality.
 */
export const STATIC_BITRATE_FACTOR = 0.45;
const MIN_VIDEO_BITRATE = 1_500_000;

export type ContentKind = "static" | "motion";

/** Target video bitrate from pixels per second, with a lower bits-per-pixel at larger sizes. */
export function videoBitrate(width: number, height: number, fps: number, content: ContentKind = "motion"): number {
  const tier = QUALITIES.find((q) => q.shortSide >= Math.min(width, height)) ?? QUALITIES[QUALITIES.length - 1];
  const factor = content === "static" ? STATIC_BITRATE_FACTOR : 1;
  const raw = Math.round(width * height * fps * tier.bpp * factor);
  return Math.min(50_000_000, Math.max(MIN_VIDEO_BITRATE, raw));
}

export function estimateBytes(
  width: number,
  height: number,
  fps: number,
  audio: AudioQuality,
  seconds: number,
  content: ContentKind = "motion",
) {
  return ((videoBitrate(width, height, fps, content) + AUDIO_BITRATE[audio]) * seconds) / 8;
}

// ---- encoder probe -----------------------------------------------------------------------------

function avcCodec(width: number, height: number, fps: number): string {
  const rate = width * height * fps;
  const levels: [number, number][] = [
    [27.6e6, 0x1f], // 3.1
    [62.9e6, 0x28], // 4.0
    [133.8e6, 0x2a], // 4.2
    [151e6, 0x32], // 5.0
    [251.6e6, 0x33], // 5.1
  ];
  const level = levels.find(([max]) => rate <= max)?.[1] ?? 0x34; // 5.2
  return `avc1.6400${level.toString(16).toUpperCase().padStart(2, "0")}`;
}

function vp9Codec(width: number, height: number, fps: number): string {
  const rate = width * height * fps;
  const level = rate <= 27.7e6 ? "31" : rate <= 83.6e6 ? "41" : rate <= 534e6 ? "51" : "52";
  return `vp09.00.${level}.08`;
}

/**
 * Asks WebCodecs whether this browser can encode the size and frame rate. MediaRecorder uses the same
 * encoders, so "no" is a strong warning; "unknown" means the browser can't say.
 */
export async function probeEncoder(
  format: ContainerFormat,
  width: number,
  height: number,
  fps: number,
): Promise<"yes" | "no" | "unknown"> {
  if (typeof VideoEncoder === "undefined") return "unknown";
  try {
    const r = await VideoEncoder.isConfigSupported({
      codec: format === "mp4" ? avcCodec(width, height, fps) : vp9Codec(width, height, fps),
      width,
      height,
      framerate: fps,
      bitrate: videoBitrate(width, height, fps),
    });
    return r.supported ? "yes" : "no";
  } catch {
    return "unknown";
  }
}
