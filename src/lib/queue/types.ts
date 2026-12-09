import type { Layer } from "@/lib/render/frame";
import type { AudioQuality, BitrateProfile, ContainerFormat } from "@/lib/export/formats";
import type { EncoderPreference, VideoCodecChoice } from "@/lib/export-engine/codecs";
import type { EngineStats } from "@/lib/export-engine/protocol";
import type { Smoothing } from "@/lib/export-engine/timeline";
import type { AspectKey, WatermarkConfig } from "@/types/style";

export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled" | "interrupted";
/**
 * "studio": deterministic frame-by-frame render in a worker, encoded with WebCodecs and written as MP4/WebM.
 * "compat": records a playing canvas with MediaRecorder. Only for browsers without WebCodecs; frame timing
 * depends on how busy the machine is, so it is never chosen automatically.
 */
export type Engine = "studio" | "compat";

export interface ExportSettings {
  engine: Engine;
  format: ContainerFormat;
  /** studio engine: video codec inside the container (H.264 for MP4, VP9 for WebM unless changed) */
  codec: VideoCodecChoice;
  /** studio engine: average several moments per frame for softer motion */
  smoothing: Smoothing;
  /** studio engine: hardware gives speed and High profile; software gives identical bytes on every machine */
  encoder: EncoderPreference;
  /** studio engine: decode sample frames from the finished file and compare them with the renderer */
  verify: boolean;
  shortSide: number;
  fps: number;
  profile: BitrateProfile;
  audioQuality: AudioQuality;
  musicVolume: number;
  fadeOut: number;
  /** compatibility recorder only */
  videoSoundVolume: number;
  watermark: boolean;
}

/** A frozen copy of the project at the moment you queued the export: later edits don't change it. */
export interface JobSnapshot {
  title: string;
  layers: Layer[];
  background: { kind: "color" | "image" | "video"; color: string; dim: number };
  aspect: AspectKey;
  watermark: WatermarkConfig | null;
  audioName: string;
  audioSampleRate: number | null;
  mediaKeys: { audio: string; background: string | null; logo: string | null };
}

export interface JobResult {
  ext: string;
  size: number;
  /** where the finished file lives in the browser's private storage; null = only in memory */
  opfsName: string | null;
  durationSec: number;
  stats?: EngineStats;
  /** compatibility recorder: the tab was hidden while recording */
  interrupted?: boolean;
  /** compatibility recorder: frames drawn per second */
  achievedFps?: number;
}

export interface JobMeta {
  id: string;
  title: string;
  createdAt: number;
  status: JobStatus;
  /** 0–1 */
  progress: number;
  settings: ExportSettings;
  width: number;
  height: number;
  attempts: number;
  /** seconds of video made per second of waiting */
  speedX?: number;
  etaSec?: number;
  error?: string;
  /** machine-readable reason for a failure, so the UI can suggest a fix */
  errorCode?: string;
  result?: JobResult;
}

/** Jobs saved by earlier versions used "fast" / "realtime" and had no codec settings. */
export function normalizeSettings(s: Partial<Omit<ExportSettings, "engine">> & { engine?: string }): ExportSettings {
  const format = s.format ?? "mp4";
  return {
    engine: (s as { engine?: string }).engine === "compat" || (s as { engine?: string }).engine === "realtime" ? "compat" : "studio",
    format,
    codec: s.codec ?? (format === "mp4" ? "avc" : "vp9"),
    smoothing: s.smoothing ?? "auto",
    encoder: s.encoder ?? "auto",
    verify: s.verify ?? true,
    shortSide: s.shortSide ?? 1080,
    fps: s.fps ?? 30,
    profile: s.profile ?? "balanced",
    audioQuality: s.audioQuality ?? "original",
    musicVolume: s.musicVolume ?? 1,
    fadeOut: s.fadeOut ?? 0,
    videoSoundVolume: s.videoSoundVolume ?? 0,
    watermark: s.watermark ?? false,
  };
}
