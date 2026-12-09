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

/** 15–24 suit phones and slow machines; 23.976 / 29.97 / 59.94 are the exact NTSC rates (24000/1001 etc.); 25 / 50 match PAL; 30 / 60 are the web standards. */
export const FPS_OPTIONS = [15, 20, 23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

/** Lyric videos are mostly flat graphics, so they compress well: the profile trades size for headroom. */
export type BitrateProfile = "small" | "balanced" | "best";
export const BITRATE_FACTOR: Record<BitrateProfile, number> = { small: 0.45, balanced: 0.7, best: 1 };

export type AudioQuality = "original" | "high" | "standard";
export const AUDIO_BITRATE: Record<AudioQuality, number> = {
  original: 320_000,
  high: 192_000,
  standard: 128_000,
};

/** Target video bitrate from pixels per second, with a lower bits-per-pixel at larger sizes. */
export function videoBitrate(width: number, height: number, fps: number, profile: BitrateProfile = "balanced"): number {
  const tier = QUALITIES.find((q) => q.shortSide >= Math.min(width, height)) ?? QUALITIES[QUALITIES.length - 1];
  // frame rate costs less than linearly: neighbouring frames are nearly identical
  const rate = width * height * Math.pow(fps / 30, 0.8) * 30;
  return Math.min(50_000_000, Math.max(800_000, Math.round(rate * tier.bpp * BITRATE_FACTOR[profile])));
}

export function estimateBytes(
  width: number,
  height: number,
  fps: number,
  audio: AudioQuality,
  seconds: number,
  profile: BitrateProfile = "balanced",
) {
  return ((videoBitrate(width, height, fps, profile) + AUDIO_BITRATE[audio]) * seconds) / 8;
}
