import type { AspectKey, BackgroundConfig, WatermarkConfig } from "@/types/style";
import {
  buildBackgroundCache,
  frameSignature,
  renderFrame,
  type BackgroundSource,
  type Layer,
  type WatermarkRender,
} from "@/lib/render/frame";
import {
  AUDIO_BITRATE,
  exportSize,
  supportedFormats,
  videoBitrate,
  type AudioQuality,
  type BitrateProfile,
  type ContainerFormat,
} from "./formats";

export interface ExportJob {
  audio: Blob;
  layers: Layer[];
  background: BackgroundConfig;
  aspect: AspectKey;
  watermark?: WatermarkConfig | null;
  logo?: Blob | null;
}

export interface ExportOptions {
  format: ContainerFormat;
  /** shorter edge in px: 720, 1080, 1440 or 2160 */
  shortSide: number;
  fps: number;
  /** trades file size for headroom; see BITRATE_FACTOR */
  profile?: BitrateProfile;
  audioQuality: AudioQuality;
  /** the song's own sample rate, used when audioQuality is "original" */
  sampleRate: number | null;
  /** 0–1 */
  musicVolume: number;
  /** 0 = leave the background video's own sound out */
  videoSoundVolume: number;
  /** seconds of fade at the end of the mix */
  fadeOut: number;
}

export interface ExportHooks {
  /** the live export canvas is placed here */
  mount?: HTMLElement | null;
  onProgress: (seconds: number, total: number) => void;
}

export interface ExportResult {
  blob: Blob;
  ext: string;
  width: number;
  height: number;
  durationSec: number;
  /** the tab was hidden at some point, so frames may have been skipped */
  interrupted: boolean;
  /** frames actually drawn per second of video; below the chosen fps means the machine couldn't keep up */
  achievedFps: number;
  videoBitrate: number;
  audioBitrate: number;
}

export class ExportCancelled extends Error {
  constructor() {
    super("Export cancelled");
  }
}

const START_DELAY = 0.15; // seconds between starting the recorder and the first audio sample

async function loadBackground(
  bg: BackgroundConfig,
  withSound: boolean,
): Promise<{ source: BackgroundSource | null; video: HTMLVideoElement | null }> {
  if (!bg.url || bg.kind === "color") return { source: null, video: null };

  if (bg.kind === "image") {
    const img = new Image();
    img.src = bg.url;
    try {
      await img.decode();
    } catch {
      return { source: null, video: null };
    }
    return { source: { el: img, w: img.naturalWidth, h: img.naturalHeight }, video: null };
  }

  const v = document.createElement("video");
  v.muted = !withSound;
  v.loop = true;
  v.playsInline = true;
  v.preload = "auto";
  await new Promise<void>((resolve, reject) => {
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error("Couldn't read the background video."));
    v.src = bg.url as string;
  });
  return { source: { el: v, w: v.videoWidth, h: v.videoHeight }, video: v };
}

/**
 * Records the lyric video in real time: every frame comes from renderFrame() (the same code as the
 * preview), the song and optional background-video sound are mixed in Web Audio, and MediaRecorder
 * captures the canvas plus the mix.
 */
export function startExport(
  job: ExportJob,
  opts: ExportOptions,
  hooks: ExportHooks,
): { cancel: () => void; result: Promise<ExportResult> } {
  let cancelled = false;
  let abortLoop: (() => void) | null = null;

  const result = run();
  return {
    cancel() {
      cancelled = true;
      abortLoop?.();
    },
    result,
  };

  async function run(): Promise<ExportResult> {
    const cleanups: (() => void)[] = [];
    const cleanup = () => {
      for (const fn of cleanups.reverse()) {
        try {
          fn();
        } catch {
          /* already released */
        }
      }
    };

    try {
      const fmt = supportedFormats().find((f) => f.format === opts.format);
      if (!fmt) throw new Error("This browser can't record that format.");
      const { width, height } = exportSize(job.aspect, opts.shortSide);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.className = "w-full rounded-md";
      hooks.mount?.replaceChildren(canvas);
      cleanups.push(() => canvas.remove());
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("Couldn't create a drawing surface.");

      // --- audio: decode the song
      let ac: AudioContext;
      try {
        // "Original" keeps the file's own sample rate, so decoding doesn't resample it.
        ac =
          opts.audioQuality === "original" && opts.sampleRate
            ? new AudioContext({ sampleRate: opts.sampleRate, latencyHint: "playback" })
            : new AudioContext({ latencyHint: "playback" });
      } catch {
        ac = new AudioContext();
      }
      cleanups.push(() => void ac.close().catch(() => {}));
      await ac.resume();
      let buffer: AudioBuffer;
      try {
        buffer = await ac.decodeAudioData(await job.audio.arrayBuffer());
      } catch {
        throw new Error("Couldn't decode the audio file.");
      }
      if (cancelled) throw new ExportCancelled();
      const duration = buffer.duration;

      // --- background
      const withVideoSound = opts.videoSoundVolume > 0 && job.background.kind === "video";
      const bg = await loadBackground(job.background, withVideoSound);
      cleanups.push(() => bg.video?.pause());
      if (cancelled) throw new ExportCancelled();

      // --- mix: music + optional video sound → master (fade) → recorder
      const dest = ac.createMediaStreamDestination();
      const master = ac.createGain();
      master.connect(dest);

      const music = ac.createBufferSource();
      music.buffer = buffer;
      const musicGain = ac.createGain();
      musicGain.gain.value = opts.musicVolume;
      music.connect(musicGain).connect(master);
      cleanups.push(() => music.stop());

      if (bg.video && withVideoSound) {
        const vSource = ac.createMediaElementSource(bg.video);
        const vGain = ac.createGain();
        vGain.gain.value = opts.videoSoundVolume;
        vSource.connect(vGain).connect(master);
      }

      // --- recorder
      // Where supported, frames are pushed exactly when drawn (precise pacing at 25 / 30 / 60 fps);
      // otherwise the browser samples the canvas at the chosen rate.
      const manualFrames =
        typeof CanvasCaptureMediaStreamTrack !== "undefined" &&
        "requestFrame" in CanvasCaptureMediaStreamTrack.prototype;
      const stream = canvas.captureStream(manualFrames ? 0 : opts.fps);
      const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
      const track = dest.stream.getAudioTracks()[0];
      const combined = new MediaStream([...stream.getVideoTracks(), ...(track ? [track] : [])]);
      cleanups.push(() => combined.getTracks().forEach((t) => t.stop()));

      const vBitrate = videoBitrate(width, height, opts.fps, opts.profile ?? "balanced");
      const aBitrate = AUDIO_BITRATE[opts.audioQuality];
      const recorder = new MediaRecorder(combined, {
        mimeType: fmt.mime,
        videoBitsPerSecond: vBitrate,
        audioBitsPerSecond: aBitrate,
      });
      const chunks: Blob[] = [];
      let recorderError: Error | null = null;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onerror = () => {
        recorderError = new Error("The browser's recorder stopped unexpectedly.");
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      cleanups.push(() => {
        if (recorder.state !== "inactive") recorder.stop();
      });

      // --- keep the screen awake and note if the tab goes to the background
      try {
        const lock = await navigator.wakeLock?.request("screen");
        if (lock) cleanups.push(() => void lock.release());
      } catch {
        /* not available */
      }
      let interrupted = false;
      const onVisibility = () => {
        if (document.hidden) interrupted = true;
      };
      document.addEventListener("visibilitychange", onVisibility);
      cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));

      // a still background is drawn once; the watermark logo is decoded once
      const bgCache = bg.video
        ? null
        : (buildBackgroundCache((w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }), width, height, job.background, bg.source) as CanvasImageSource);
      let watermark: WatermarkRender | null = null;
      if (job.watermark?.enabled && job.watermark.text.trim()) {
        let logo: WatermarkRender["logo"] = null;
        if (job.logo) {
          const lb = await createImageBitmap(job.logo);
          cleanups.push(() => lb.close());
          logo = { el: lb, w: lb.width, h: lb.height };
        }
        watermark = { config: job.watermark, logo };
      }
      let lastSig = "";
      /** Returns true when it actually drew; identical frames are skipped. */
      const draw = (t: number, force = false): boolean => {
        const frame = { t, layers: job.layers, background: job.background, source: bg.source, bgCache, watermark, duration };
        const sig = bg.video ? "" : frameSignature(frame);
        if (!force && sig !== "" && sig === lastSig) return false;
        lastSig = sig;
        renderFrame(ctx, width, height, frame);
        return true;
      };
      const syncVideo = (t: number) => {
        const v = bg.video;
        if (!v || !v.duration) return;
        const expected = t % v.duration;
        const drift = Math.abs(v.currentTime - expected);
        if (drift > 0.3 && drift < v.duration - 0.3) v.currentTime = expected;
      };

      // --- go
      draw(0, true);
      if (bg.video) {
        bg.video.currentTime = 0;
        await bg.video.play().catch(() => {});
      }
      if (cancelled) throw new ExportCancelled();

      recorder.start(1000);
      const t0 = ac.currentTime + START_DELAY;
      music.start(t0);
      if (opts.fadeOut > 0) {
        const fadeStart = Math.max(t0, t0 + duration - opts.fadeOut);
        master.gain.setValueAtTime(1, fadeStart);
        master.gain.linearRampToValueAtTime(0, t0 + duration);
      }

      let drawn = 0;
      const frameDur = 1 / opts.fps;
      let nextFrameAt = 0;
      await new Promise<void>((resolve, reject) => {
        let raf = 0;
        abortLoop = () => reject(new ExportCancelled());
        cleanups.push(() => cancelAnimationFrame(raf));
        const tick = () => {
          if (cancelled) return reject(new ExportCancelled());
          if (recorderError) return reject(recorderError);
          const t = Math.max(0, ac.currentTime - t0);
          if (t >= duration) {
            draw(Math.max(0, duration - 0.001), true);
            videoTrack?.requestFrame?.();
            hooks.onProgress(duration, duration);
            return resolve();
          }
          if (manualFrames && videoTrack) {
            if (t + 0.0005 >= nextFrameAt) {
              syncVideo(t);
              if (draw(t)) drawn++;
              else drawn++; // a skipped draw still counts: the frame is identical
              videoTrack.requestFrame();
              nextFrameAt += frameDur;
              if (nextFrameAt < t - frameDur) nextFrameAt = t + frameDur; // fell behind: don't burst
            }
          } else {
            syncVideo(t);
            draw(t);
            drawn++;
          }
          hooks.onProgress(t, duration);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      });

      await new Promise((r) => setTimeout(r, 250)); // let the last frames reach the recorder
      recorder.requestData();
      recorder.stop();
      await stopped;

      let blob = new Blob(chunks, { type: fmt.mime.split(";")[0] });
      if (fmt.format === "webm") blob = await fixWebmDuration(blob);

      return {
        blob,
        ext: fmt.format,
        width,
        height,
        durationSec: duration,
        interrupted,
        achievedFps: drawn / Math.max(duration, 0.001),
        videoBitrate: vBitrate,
        audioBitrate: aBitrate,
      };
    } finally {
      cleanup();
    }
  }
}

/** Chrome writes WebM without a duration, which breaks seeking. Patch it in; fall back to the raw file. */
async function fixWebmDuration(blob: Blob): Promise<Blob> {
  try {
    const mod = (await import("webm-duration-fix")) as unknown as { default: unknown };
    const fn = (mod.default as { default?: unknown })?.default ?? mod.default;
    if (typeof fn === "function") return await (fn as (b: Blob) => Promise<Blob>)(blob);
  } catch {
    /* keep the unpatched file */
  }
  return blob;
}
