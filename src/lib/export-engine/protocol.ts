import type { Layer } from "@/lib/render/frame";
import type { AudioQuality, ContainerFormat } from "@/lib/export/formats";
import type { BackgroundConfig, WatermarkConfig } from "@/types/style";
import type { EncoderPreference, VideoCodecChoice } from "./codecs";

/** Everything the worker needs. Blobs are shared with the worker, not copied. */
export interface EngineJob {
  id: string;
  format: ContainerFormat;
  codec: VideoCodecChoice;
  width: number;
  height: number;
  /** may be fractional: 23.976, 29.97, 59.94 are treated as exact 24000/1001 etc. */
  fps: number;
  videoBitrate: number;
  encoder: EncoderPreference;
  /** moments averaged per frame; 1 = off */
  smoothingSamples: number;
  /** after exporting, decode this many frames from the file and compare them with the renderer (0 = skip) */
  verifyFrames: number;
  audio: { quality: AudioQuality; volume: number; fadeOut: number };
  audioBlob: Blob;
  layers: Layer[];
  background: Pick<BackgroundConfig, "kind" | "color" | "dim">;
  backgroundBlob: Blob | null;
  watermark: WatermarkConfig | null;
  logoBlob: Blob | null;
}

export interface EngineProgress {
  /** seconds of video finished */
  t: number;
  total: number;
  frames: number;
  /** frames actually drawn; the rest were identical to the one before */
  rendered: number;
  wallMs: number;
  stage: "rendering" | "verifying";
}

export interface Verification {
  checked: number;
  /** every checked frame decoded to a close match of what the renderer produces for that frame number */
  ok: boolean;
  /** each decoded frame is closer to its own frame number than to its neighbours: no off-by-one timing */
  frameAccurate: boolean;
  minPsnr: number;
  /** output file's audio length minus the video length, in milliseconds */
  avDriftMs: number | null;
  note?: string;
}

export interface EngineStats {
  frames: number;
  rendered: number;
  skipped: number;
  wallMs: number;
  /** seconds of video made per second of waiting */
  speedX: number;
  fps: number;
  /** largest gap between a frame's timestamp and the exact i/fps, in µs: the rounding error, never accumulated */
  maxTimestampErrorUs: number;
  video: { codec: VideoCodecChoice; codecString: string; profile: string; acceleration: string; bitrate: number };
  audio: { codec: string; passthrough: boolean };
  smoothingSamples: number;
  usedOpfs: boolean;
  verification: Verification | null;
}

export interface EngineResult {
  file: Blob;
  /** the OPFS file name, when the result is stored there */
  opfsName: string | null;
  ext: string;
  durationSec: number;
  stats: EngineStats;
}

export type ToWorker = { type: "start"; job: EngineJob } | { type: "cancel" };
export type FromWorker =
  | { type: "progress"; progress: EngineProgress }
  | { type: "done"; result: EngineResult }
  | { type: "error"; message: string; code: string };

export class EngineError extends Error {
  constructor(
    public code: "no-video-encoder" | "no-audio-encoder" | "no-audio" | "unsupported" | "cancelled" | "failed",
    message: string,
  ) {
    super(message);
  }
}
