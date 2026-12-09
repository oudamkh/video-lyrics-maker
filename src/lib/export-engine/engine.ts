/// <reference lib="webworker" />
import { ALL_FORMATS, BlobSource, EncodedVideoPacketSource, Input } from "mediabunny";
import type { WatermarkRender } from "@/lib/render/frame";
import { createAudioStage } from "./audio-stage";
import { loadBackground } from "./background";
import { planVideoEncoder } from "./codecs";
import { FrameRenderer, type Surface } from "./frame-renderer";
import { createMuxer } from "./muxer";
import { EngineError, type EngineJob, type EngineProgress, type EngineResult } from "./protocol";
import { gopFrames, makeFrameGrid, sampleIndexes } from "./timeline";
import { verifyOutput } from "./verify";
import { VideoStage } from "./video-stage";

export interface EngineHooks {
  cancelled: () => boolean;
  onProgress: (p: EngineProgress) => void;
}

const PROGRESS_EVERY_MS = 250;
const makeSurface = (w: number, h: number): Surface => {
  const canvas = new OffscreenCanvas(w, h);
  return { canvas, ctx: canvas.getContext("2d") as unknown as CanvasRenderingContext2D };
};

/**
 * The export pipeline, in order:
 *
 *   timeline  →  frame renderer  →  OffscreenCanvas  →  VideoEncoder ┐
 *                                                                      ├→  MP4 muxer  →  file
 *   song      →  decoder / gain  →  AudioEncoder (or copied)         ┘
 *
 * Runs in a worker. Nothing here reads a clock or depends on how fast the machine is: the frame grid decides
 * every timestamp, so a slow computer takes longer and produces the same video.
 */
export async function runEngine(job: EngineJob, hooks: EngineHooks): Promise<EngineResult> {
  const started = performance.now();
  const { width: W, height: H } = job;
  const cancelledError = () => new EngineError("cancelled", "Export cancelled");

  // ---- 1. timeline: how long, how many frames
  const audioInput = new Input({ source: new BlobSource(job.audioBlob), formats: ALL_FORMATS });
  const aTrack = await audioInput.getPrimaryAudioTrack();
  if (!aTrack) throw new EngineError("no-audio", "Couldn't read audio from the song file.");
  const duration = await audioInput.computeDuration();
  const grid = makeFrameGrid(duration, job.fps);

  // ---- 2. encoder: pick a configuration this browser supports
  const plan = await planVideoEncoder({ codec: job.codec, width: W, height: H, fps: grid.fps, bitrate: job.videoBitrate, preference: job.encoder });
  if (!plan) {
    const name = { avc: "H.264", vp9: "VP9", av1: "AV1" }[job.codec];
    throw new EngineError("no-video-encoder", `This browser can't encode ${name} at ${W}×${H} and ${grid.fps} fps${job.encoder === "software" ? " in software" : ""}.`);
  }

  // ---- 3. frame renderer (with its background media and watermark logo)
  const bg = await loadBackground(job.background.kind, job.backgroundBlob, W, H);
  let logo: WatermarkRender["logo"] = null;
  let logoBitmap: ImageBitmap | null = null;
  if (job.watermark?.enabled && job.logoBlob) {
    logoBitmap = await createImageBitmap(job.logoBlob);
    logo = { el: logoBitmap, w: logoBitmap.width, h: logoBitmap.height };
  }
  const renderer = new FrameRenderer(
    { width: W, height: H, layers: job.layers, background: job.background, still: bg.still, video: bg.video, watermark: job.watermark, logo, smoothingSamples: job.smoothingSamples },
    grid,
    duration,
    makeSurface,
  );

  // ---- 4. muxer and the two encoders feeding it
  const mux = await createMuxer(job.format, `${job.id}.${job.format}`);
  const videoSource = new EncodedVideoPacketSource(plan.codec);
  mux.output.addVideoTrack(videoSource, { frameRate: grid.fps });
  const audio = await createAudioStage(job, aTrack, duration);
  mux.output.addAudioTrack(audio.source);
  const video = new VideoStage(plan, grid, gopFrames(grid.fps), (packet, meta) => videoSource.add(packet, meta));

  let framesDone = 0;
  let lastReport = 0;
  const report = (stage: EngineProgress["stage"]) =>
    hooks.onProgress({ t: framesDone * (grid.den / grid.num), total: duration, frames: framesDone, rendered: renderer.rendered, wallMs: performance.now() - started, stage });

  const videoLoop = async () => {
    for (let i = 0; i < grid.frameCount; i++) {
      if (hooks.cancelled()) throw cancelledError();
      await renderer.render(i); // draws frame i, or leaves the canvas alone if it's identical to frame i-1
      await video.encode(i, renderer.surface.canvas);
      framesDone = i + 1;
      const now = performance.now();
      if (now - lastReport >= PROGRESS_EVERY_MS) {
        lastReport = now;
        report("rendering");
      }
    }
    await video.finish();
  };

  const closeInputs = async () => {
    logoBitmap?.close();
    await bg.close();
    audioInput.dispose();
  };

  try {
    await mux.output.start();
    await Promise.all([videoLoop(), audio.run(hooks.cancelled)]);
    await mux.output.finalize();
  } catch (e) {
    video.abort();
    try {
      await mux.output.cancel();
    } catch {
      /* already closed */
    }
    await mux.discard();
    await closeInputs();
    throw e;
  }

  const { file, opfsName } = await mux.collect();
  const wallMs = performance.now() - started;

  // ---- 5. check the finished file against the renderer
  let verification = null;
  if (job.verifyFrames > 0) {
    report("verifying");
    try {
      verification = await verifyOutput(file, renderer, grid, sampleIndexes(grid.frameCount, job.verifyFrames));
    } catch (e) {
      verification = { checked: 0, ok: false, frameAccurate: false, minPsnr: 0, avDriftMs: null, note: `Couldn't read the file back: ${e instanceof Error ? e.message : e}` };
    }
  }
  await closeInputs();

  // largest rounding error between a frame's timestamp and its exact i/fps, in µs
  let maxErr = 0;
  for (let i = 0; i < grid.frameCount; i += Math.max(1, Math.floor(grid.frameCount / 500))) {
    maxErr = Math.max(maxErr, Math.abs(grid.startUs(i) - (i * grid.den * 1e6) / grid.num));
  }

  return {
    file,
    opfsName,
    ext: job.format,
    durationSec: duration,
    stats: {
      frames: grid.frameCount,
      rendered: renderer.rendered,
      skipped: grid.frameCount - renderer.rendered,
      wallMs,
      speedX: duration / Math.max(0.001, wallMs / 1000),
      fps: grid.fps,
      maxTimestampErrorUs: maxErr,
      video: { codec: plan.codec, codecString: plan.codecString, profile: plan.profile, acceleration: plan.acceleration, bitrate: plan.config.bitrate ?? job.videoBitrate },
      audio: { codec: audio.codec, passthrough: audio.passthrough },
      smoothingSamples: job.smoothingSamples,
      usedOpfs: mux.usedOpfs,
      verification,
    },
  };
}

