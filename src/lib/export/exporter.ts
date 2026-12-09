import type { LyricLine } from "@/types/lyrics";
import type { AspectKey, BackgroundConfig, LyricStyle } from "@/types/style";
import { verifyLicense } from "@/lib/license/token";
import { makeBackgroundLayer, renderFrame, type BackgroundSource } from "@/lib/render/frame";
import { prepareWatermark, resolveWatermark, type WatermarkSpec } from "@/lib/render/watermark";
import { acquireAudioContext } from "./audio-context";
import { decodeAudio } from "./decode-cache";
import { ExportCancelled, ExportError, toExportError } from "./errors";
import {
  AUDIO_BITRATE,
  exportSize,
  supportedFormats,
  videoBitrate,
  type AudioQuality,
  type ContainerFormat,
} from "./formats";

export { ExportCancelled, ExportError } from "./errors";

/** Everything a job needs, captured when it was queued so later edits can't change it. */
export interface ExportJob {
  audio: File;
  lines: LyricLine[];
  style: LyricStyle;
  /** `file` is what's used; the exporter makes (and frees) its own object URL */
  background: BackgroundConfig;
  aspect: AspectKey;
}

export interface ExportOptions {
  format: ContainerFormat;
  /** shorter edge in px: 720, 1080, 1440 or 2160 */
  shortSide: number;
  fps: number;
  audioQuality: AudioQuality;
  /** the song's own sample rate, used when audioQuality is "original" */
  sampleRate: number | null;
  /** 0–1 */
  musicVolume: number;
  /** 0 = leave the background video's own sound out */
  videoSoundVolume: number;
  /** seconds of fade at the end of the mix */
  fadeOut: number;
  /** what the person asked for; without a valid licence the standard mark is used regardless */
  watermark: WatermarkSpec | null;
  licenseToken: string | null;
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
  /** the tab was hidden at some point; the recording was paused while it was */
  interrupted: boolean;
  pausedSec: number;
  /** frames actually drawn per second of video; below the chosen fps means the machine couldn't keep up */
  achievedFps: number;
  videoBitrate: number;
  audioBitrate: number;
  watermarked: boolean;
}

const START_DELAY = 0.15; // seconds between starting the recorder and the first audio sample
const STALL_MS = 4000; // the audio clock not moving this long means audio has stopped

async function loadBackground(
  bg: BackgroundConfig,
  withSound: boolean,
  cleanups: (() => void)[],
): Promise<{ source: BackgroundSource | null; video: HTMLVideoElement | null }> {
  if (!bg.file || bg.kind === "color") return { source: null, video: null };

  const url = URL.createObjectURL(bg.file);
  cleanups.push(() => URL.revokeObjectURL(url));

  if (bg.kind === "image") {
    const img = new Image();
    img.src = url;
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
    v.onerror = () => reject(new ExportError("background", "Couldn't read the background video."));
    v.src = url;
  });
  cleanups.push(() => {
    v.pause();
    v.removeAttribute("src");
    v.load();
  });
  return { source: { el: v, w: v.videoWidth, h: v.videoHeight }, video: v };
}

/**
 * Records the lyric video in real time: every frame comes from renderFrame() (the same code as the
 * preview), the song and optional background-video sound are mixed in Web Audio, and MediaRecorder
 * captures the canvas plus the mix.
 *
 * If the tab is hidden mid-export the recording is paused, and resumes when it's back, so the file
 * stays in sync instead of freezing or skipping.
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
    const checkCancelled = () => {
      if (cancelled) throw new ExportCancelled();
    };

    try {
      const fmt = supportedFormats().find((f) => f.format === opts.format);
      if (!fmt) throw new ExportError("unsupported", "This browser can't record that format.");
      const { width, height } = exportSize(job.aspect, opts.shortSide);

      const licence = opts.licenseToken ? await verifyLicense(opts.licenseToken) : null;
      const watermark = resolveWatermark(opts.watermark, licence?.state === "valid");

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.className = "mx-auto max-h-56 w-auto max-w-full rounded-md";
      hooks.mount?.replaceChildren(canvas);
      cleanups.push(() => {
        canvas.remove();
        canvas.width = canvas.height = 0; // lets the browser free the pixel buffer now
      });
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new ExportError("unsupported", "Couldn't create a drawing surface.");

      // Make sure any web font used by the lyrics is ready before the first frame.
      try {
        await document.fonts?.ready;
      } catch {
        /* fonts API unavailable */
      }

      // --- audio: context (already unlocked by the tap that queued the job) and the decoded song
      const { ac, owned } = await acquireAudioContext({
        sampleRate: opts.audioQuality === "original" ? opts.sampleRate : null,
      });
      if (owned) cleanups.push(() => void ac.close().catch(() => {}));
      let buffer: AudioBuffer;
      try {
        buffer = await decodeAudio(ac, job.audio);
      } catch (e) {
        throw new ExportError("decode", "Couldn't decode the audio file.", { cause: e });
      }
      checkCancelled();
      const duration = buffer.duration;

      // --- background
      const withVideoSound = opts.videoSoundVolume > 0 && job.background.kind === "video";
      const bg = await loadBackground(job.background, withVideoSound, cleanups);
      checkCancelled();

      // Colour and image backgrounds never change, so draw them once and reuse the result.
      const layer = bg.video ? null : makeBackgroundLayer(width, height, job.background, bg.source);
      if (layer) {
        cleanups.push(() => {
          layer.width = layer.height = 0;
        });
      }

      // --- mix: music + optional video sound → master (fade) → recorder
      const dest = ac.createMediaStreamDestination();
      const master = ac.createGain();
      master.connect(dest);
      cleanups.push(() => master.disconnect());

      const music = ac.createBufferSource();
      music.buffer = buffer;
      const musicGain = ac.createGain();
      musicGain.gain.value = opts.musicVolume;
      music.connect(musicGain).connect(master);
      cleanups.push(() => {
        music.stop();
        music.disconnect();
      });

      if (bg.video && withVideoSound) {
        const vSource = ac.createMediaElementSource(bg.video);
        const vGain = ac.createGain();
        vGain.gain.value = opts.videoSoundVolume;
        vSource.connect(vGain).connect(master);
        cleanups.push(() => vSource.disconnect());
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

      const content = job.background.kind === "video" ? "motion" : "static";
      const vBitrate = videoBitrate(width, height, opts.fps, content);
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
        recorderError = new ExportError("recorder", "The browser's recorder stopped unexpectedly.");
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      cleanups.push(() => {
        if (recorder.state !== "inactive") recorder.stop();
        chunks.length = 0;
      });

      // --- keep the screen awake
      try {
        const lock = await navigator.wakeLock?.request("screen");
        if (lock) cleanups.push(() => void lock.release());
      } catch {
        /* not available */
      }

      // --- tab hidden: pause the recording and the audio clock together, resume when back
      let interrupted = false;
      let heldByUs = false;
      let hiddenAt = 0;
      let pausedMs = 0;
      let lastClock = -1;
      let lastClockAt = performance.now();
      const onVisibility = () => {
        if (document.hidden) {
          if (heldByUs) return;
          heldByUs = true;
          interrupted = true;
          hiddenAt = performance.now();
          if (recorder.state === "recording") recorder.pause();
          bg.video?.pause();
          void ac.suspend().catch(() => {});
        } else if (heldByUs) {
          heldByUs = false;
          pausedMs += performance.now() - hiddenAt;
          void (async () => {
            await ac.resume().catch(() => {});
            if (bg.video) await bg.video.play().catch(() => {});
            if (recorder.state === "paused") recorder.resume();
            lastClockAt = performance.now();
          })();
        }
      };
      document.addEventListener("visibilitychange", onVisibility);
      cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));
      cleanups.push(() => {
        // never leave the shared context suspended for the next job
        if (heldByUs) void ac.resume().catch(() => {});
      });

      const stampWatermark = watermark ? prepareWatermark(ctx, width, height, watermark) : null;
      const draw = (t: number) => {
        renderFrame(ctx, width, height, {
          t,
          lines: job.lines,
          style: job.style,
          background: job.background,
          source: bg.source,
          backgroundLayer: layer,
        });
        stampWatermark?.();
      };
      const syncVideo = (t: number) => {
        const v = bg.video;
        if (!v || !v.duration) return;
        const expected = t % v.duration;
        const drift = Math.abs(v.currentTime - expected);
        if (drift > 0.3 && drift < v.duration - 0.3) v.currentTime = expected;
      };

      // --- go
      draw(0);
      if (bg.video) {
        bg.video.currentTime = 0;
        await bg.video.play().catch(() => {});
      }
      checkCancelled();

      recorder.start(1000);
      const t0 = ac.currentTime + START_DELAY;
      music.start(t0);
      if (opts.fadeOut > 0) {
        const fadeStart = Math.max(t0, t0 + duration - opts.fadeOut);
        master.gain.setValueAtTime(1, fadeStart);
        master.gain.linearRampToValueAtTime(0, t0 + duration);
      }
      lastClockAt = performance.now();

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

          // Watchdog: if the audio clock stops while we're in front, audio has been cut off (a
          // locked phone, a revoked permission). Fail with a clear message instead of hanging.
          const clock = ac.currentTime;
          const nowMs = performance.now();
          if (clock !== lastClock) {
            lastClock = clock;
            lastClockAt = nowMs;
          } else if (!document.hidden && !heldByUs && nowMs - lastClockAt > STALL_MS) {
            return reject(
              new ExportError("audio-blocked", "Audio stopped during the export. Keep the screen on and this tab in front, then try again."),
            );
          }

          const t = Math.max(0, clock - t0);
          if (t >= duration) {
            draw(Math.max(0, duration - 0.001));
            videoTrack?.requestFrame?.();
            hooks.onProgress(duration, duration);
            return resolve();
          }
          if (manualFrames && videoTrack) {
            if (t + 0.0005 >= nextFrameAt) {
              syncVideo(t);
              draw(t);
              videoTrack.requestFrame();
              drawn++;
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
      chunks.length = 0;
      if (fmt.format === "webm") blob = await fixWebmDuration(blob);

      return {
        blob,
        ext: fmt.format,
        width,
        height,
        durationSec: duration,
        interrupted,
        pausedSec: pausedMs / 1000,
        achievedFps: drawn / Math.max(duration, 0.001),
        videoBitrate: vBitrate,
        audioBitrate: aBitrate,
        watermarked: watermark !== null,
      };
    } catch (e) {
      throw toExportError(e);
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
