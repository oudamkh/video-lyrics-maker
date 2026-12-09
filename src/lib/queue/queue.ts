import { create } from "zustand";
import { startExport as startRecorderExport, ExportCancelled } from "@/lib/export/exporter";
import { exportSize, videoBitrate } from "@/lib/export/formats";
import { startExport as startStudioExport } from "@/lib/export-engine/client";
import { EngineError, type EngineJob } from "@/lib/export-engine/protocol";
import { audioCopyPossible, engineAvailable, probeEngine } from "@/lib/export-engine/support";
import { smoothingSamples } from "@/lib/export-engine/timeline";
import { recordExport } from "@/lib/metrics";
import { opfsSupported, readExport, removeExport } from "@/lib/opfs";
import { downloadBlob } from "@/lib/project/file";
import { layersFromTracks } from "@/lib/tracks";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import { useUiStore } from "@/store/ui-store";
import { useWatermarkStore } from "@/store/watermark-store";
import * as persist from "./persist";
import { normalizeSettings, type ExportSettings, type JobMeta, type JobSnapshot } from "./types";

interface QueueState {
  jobs: JobMeta[];
  loaded: boolean;
}
export const useQueueStore = create<QueueState>(() => ({ jobs: [], loaded: false }));

/** Things that can't live in the store: blobs, and the handle to cancel a running job. */
interface Runtime {
  snapshot: JobSnapshot;
  audio?: Blob;
  background?: Blob | null;
  logo?: Blob | null;
  cancel?: () => void;
  memResult?: Blob;
}
const runtime = new Map<string, Runtime>();

const jobs = () => useQueueStore.getState().jobs;
const find = (id: string) => jobs().find((j) => j.id === id);
let indexTimer: ReturnType<typeof setTimeout> | undefined;

function saveIndexSoon() {
  clearTimeout(indexTimer);
  indexTimer = setTimeout(() => void persist.saveIndex(jobs()), 300);
}
function patch(id: string, p: Partial<JobMeta>, save = true) {
  useQueueStore.setState((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...p } : j)) }));
  if (save) saveIndexSoon();
}

// ---- adding work ------------------------------------------------------------------------------

export type EnqueueResult = { ok: true; id: string } | { ok: false; error: string };

/** Freeze the project as it is right now and add it to the queue. */
export async function enqueueExport(settings: ExportSettings): Promise<EnqueueResult> {
  const project = useProjectStore.getState();
  const style = useStyleStore.getState();
  const wm = useWatermarkStore.getState();
  if (!project.audioFile) return { ok: false, error: "Add a song first." };

  const engine = settings.engine;
  const { width, height } = exportSize(style.aspect, settings.shortSide);
  if (engine === "studio") {
    // The studio engine is the only automatic choice. If it can't do this export, say why rather than quietly
    // switching to a recorder whose frame timing can't be guaranteed.
    const probe = await probeEngine({
      format: settings.format,
      codec: settings.codec,
      width,
      height,
      fps: settings.fps,
      bitrate: videoBitrate(width, height, settings.fps, settings.profile),
      audio: settings.audioQuality,
      encoder: settings.encoder,
      audioCopy: settings.audioQuality === "original" && settings.musicVolume === 1 && settings.fadeOut <= 0 && audioCopyPossible(project.meta?.codec, settings.format),
    });
    if (!probe.ok) {
      return {
        ok: false,
        error: engineAvailable()
          ? `${probe.reason} Choose a smaller size, another codec or format, or let the browser pick the encoder.`
          : `${probe.reason} The compatibility recorder works here, but its frame timing is not exact. You can choose it under Method.`,
      };
    }
  }

  const audio = project.audioFile;
  const bgFile = style.background.file;
  const logo = settings.watermark ? wm.logo : null;
  const keys = {
    audio: persist.fingerprint(audio),
    background: bgFile ? persist.fingerprint(bgFile) : null,
    logo: logo ? persist.fingerprint(logo) : null,
  };

  const id = crypto.randomUUID();
  const snapshot: JobSnapshot = {
    title: project.meta?.title ?? audio.name.replace(/\.[^.]+$/, ""),
    layers: layersFromTracks(project.tracks),
    background: { kind: style.background.kind, color: style.background.color, dim: style.background.dim },
    aspect: style.aspect,
    watermark: settings.watermark && wm.config.enabled ? wm.config : null,
    audioName: audio.name,
    audioSampleRate: project.meta?.sampleRate ?? null,
    mediaKeys: keys,
  };
  const finalSettings = normalizeSettings(settings);
  runtime.set(id, { snapshot, audio, background: bgFile, logo });

  const meta: JobMeta = {
    id,
    title: snapshot.title,
    createdAt: Date.now(),
    status: "queued",
    progress: 0,
    settings: finalSettings,
    width,
    height,
    attempts: 0,
  };
  useQueueStore.setState((s) => ({ jobs: [...s.jobs, meta] }));

  // Keep a copy on disk so the job survives a reload or crash.
  void (async () => {
    await persist.putMedia(keys.audio, audio);
    if (bgFile && keys.background) await persist.putMedia(keys.background, bgFile);
    if (logo && keys.logo) await persist.putMedia(keys.logo, logo);
    await persist.saveJob(id, { snapshot, settings: finalSettings });
    await persist.saveIndex(jobs());
  })();

  void pump();
  return { ok: true, id };
}

// ---- running ----------------------------------------------------------------------------------

let pumping = false;

/** One job at a time: encoders are heavy, and two at once would just both be slow. */
export async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      const next = jobs().find((j) => j.status === "queued");
      if (!next) break;
      await runJob(next.id);
    }
  } finally {
    pumping = false;
    syncTitle();
  }
}

async function ensureRuntime(id: string): Promise<Runtime | null> {
  const have = runtime.get(id);
  if (have?.audio) return have;
  const saved = await persist.loadJob(id);
  if (!saved) return null;
  const audio = await persist.getMedia(saved.snapshot.mediaKeys.audio);
  if (!audio) return null;
  const rt: Runtime = {
    snapshot: saved.snapshot,
    audio,
    background: await persist.getMedia(saved.snapshot.mediaKeys.background),
    logo: await persist.getMedia(saved.snapshot.mediaKeys.logo),
    memResult: have?.memResult,
  };
  runtime.set(id, rt);
  return rt;
}

async function runJob(id: string) {
  const meta = find(id);
  if (!meta) return;
  const rt = await ensureRuntime(id);
  if (!rt || !rt.audio) {
    return patch(id, { status: "failed", error: "The saved data for this export is missing. Add it to the queue again.", errorCode: "missing-data" });
  }
  patch(id, { status: "running", progress: 0, error: undefined, errorCode: undefined, attempts: meta.attempts + 1 });
  syncTitle();

  try {
    if (meta.settings.engine === "studio") await runStudio(meta, rt);
    else await runCompat(meta, rt);
  } catch (e) {
    const cancelled = e instanceof ExportCancelled || (e instanceof EngineError && e.code === "cancelled");
    patch(id, cancelled
      ? { status: "cancelled", error: undefined }
      : { status: "failed", error: e instanceof Error ? e.message : "The export failed.", errorCode: e instanceof EngineError ? e.code : "failed" });
  } finally {
    rt.cancel = undefined;
    // free the blobs; the copy on disk is enough for a retry
    rt.audio = undefined;
    rt.background = undefined;
    rt.logo = undefined;
  }
}

async function runStudio(meta: JobMeta, rt: Runtime) {
  const s = meta.settings;
  const snap = rt.snapshot;
  const job: EngineJob = {
    id: meta.id,
    format: s.format,
    codec: s.codec,
    width: meta.width,
    height: meta.height,
    fps: s.fps,
    videoBitrate: videoBitrate(meta.width, meta.height, s.fps, s.profile),
    encoder: s.encoder,
    smoothingSamples: smoothingSamples(s.smoothing, s.fps),
    verifyFrames: s.verify ? 6 : 0,
    audio: { quality: s.audioQuality, volume: s.musicVolume, fadeOut: s.fadeOut },
    audioBlob: rt.audio as Blob,
    layers: snap.layers,
    background: snap.background,
    backgroundBlob: rt.background ?? null,
    watermark: snap.watermark,
    logoBlob: rt.logo ?? null,
  };
  const h = startStudioExport(job, (p) => {
    const speedX = p.t / Math.max(0.001, p.wallMs / 1000);
    patch(meta.id, { progress: p.stage === "verifying" ? 0.99 : (p.t / p.total) * 0.99, speedX, etaSec: (p.total - p.t) / Math.max(0.01, speedX) }, false);
    syncTitle();
  });
  rt.cancel = h.cancel;
  const res = await h.result;

  recordExport({ speedX: res.stats.speedX, frames: res.stats.frames, rendered: res.stats.rendered, skipped: res.stats.skipped, wallMs: res.stats.wallMs, usedWorker: true });
  if (!res.opfsName) rt.memResult = res.file;
  patch(meta.id, {
    status: "done",
    progress: 1,
    etaSec: 0,
    speedX: res.stats.speedX,
    result: { ext: res.ext, size: res.file.size, opfsName: res.opfsName, durationSec: res.durationSec, stats: res.stats },
  });
}

async function runCompat(meta: JobMeta, rt: Runtime) {
  const s = meta.settings;
  const snap = rt.snapshot;
  const bgUrl = rt.background ? URL.createObjectURL(rt.background) : null;
  try {
    const h = startRecorderExport(
      {
        audio: rt.audio as Blob,
        layers: snap.layers,
        background: { ...snap.background, url: bgUrl, fileName: null, file: null },
        aspect: snap.aspect,
        watermark: snap.watermark,
        logo: rt.logo ?? null,
      },
      {
        format: s.format,
        shortSide: s.shortSide,
        fps: s.fps,
        profile: s.profile,
        audioQuality: s.audioQuality,
        sampleRate: snap.audioSampleRate,
        musicVolume: s.musicVolume,
        videoSoundVolume: s.videoSoundVolume,
        fadeOut: s.fadeOut,
      },
      {
        mount: useUiStore.getState().exportMount,
        onProgress: (t, total) => patch(meta.id, { progress: t / total, etaSec: total - t }, false),
      },
    );
    rt.cancel = h.cancel;
    const res = await h.result;
    recordExport({ speedX: 1, frames: Math.round(res.achievedFps * res.durationSec), rendered: 0, skipped: 0, wallMs: res.durationSec * 1000, usedWorker: false });
    rt.memResult = res.blob;
    patch(meta.id, {
      status: "done",
      progress: 1,
      etaSec: 0,
      result: { ext: res.ext, size: res.blob.size, opfsName: null, durationSec: res.durationSec, interrupted: res.interrupted, achievedFps: res.achievedFps },
    });
  } finally {
    if (bgUrl) URL.revokeObjectURL(bgUrl);
  }
}

function syncTitle() {
  if (typeof document === "undefined") return;
  const running = jobs().find((j) => j.status === "running");
  const base = document.title.replace(/^\(\d+%\)\s*/, "");
  document.title = running ? `(${Math.round(running.progress * 100)}%) ${base}` : base;
}

// ---- controlling jobs -------------------------------------------------------------------------

export function cancelJob(id: string) {
  const j = find(id);
  if (!j) return;
  if (j.status === "running") runtime.get(id)?.cancel?.();
  else if (j.status === "queued") patch(id, { status: "cancelled" });
}

/** Start a failed, cancelled or interrupted job again, optionally with changed settings (e.g. a different engine). */
export function retryJob(id: string, changes: Partial<ExportSettings> = {}) {
  const j = find(id);
  if (!j || j.status === "running" || j.status === "queued" || j.status === "done") return;
  const settings = normalizeSettings({ ...j.settings, ...changes });
  patch(id, { status: "queued", progress: 0, error: undefined, errorCode: undefined, settings });
  void persist.saveJob(id, { snapshot: runtime.get(id)?.snapshot ?? ({} as JobSnapshot), settings });
  void pump();
}

export async function removeJob(id: string) {
  const j = find(id);
  if (!j) return;
  if (j.status === "running") runtime.get(id)?.cancel?.();
  if (j.result?.opfsName) await removeExport(j.result.opfsName);
  const snap = runtime.get(id)?.snapshot ?? (await persist.loadJob(id))?.snapshot;
  runtime.delete(id);
  useQueueStore.setState((s) => ({ jobs: s.jobs.filter((x) => x.id !== id) }));
  await persist.deleteJob(id);
  if (snap) await collectMedia(Object.values(snap.mediaKeys).filter(Boolean) as string[]);
  await persist.saveIndex(jobs());
}

export async function clearFinished() {
  for (const j of jobs().filter((x) => ["done", "failed", "cancelled", "interrupted"].includes(x.status))) await removeJob(j.id);
}

/** Delete media nothing refers to any more. */
async function collectMedia(keys: string[]) {
  const stillUsed = new Set<string>();
  for (const j of jobs()) {
    const s = runtime.get(j.id)?.snapshot ?? (await persist.loadJob(j.id))?.snapshot;
    Object.values(s?.mediaKeys ?? {}).forEach((k) => k && stillUsed.add(k));
  }
  for (const k of keys) if (!stillUsed.has(k)) await persist.deleteMedia(k);
}

export async function getJobFile(id: string): Promise<Blob | null> {
  const j = find(id);
  if (!j?.result) return null;
  if (j.result.opfsName) return readExport(j.result.opfsName);
  return runtime.get(id)?.memResult ?? null;
}

export function jobFileName(j: JobMeta) {
  const safe = j.title.replace(/[^\w\- ]+/g, "").trim() || "lyric-video";
  return `${safe} ${j.height}p${j.settings.fps}.${j.result?.ext ?? j.settings.format}`;
}

export async function downloadJob(id: string) {
  const j = find(id);
  const file = await getJobFile(id);
  if (j && file) downloadBlob(file, jobFileName(j));
  return !!file;
}

// ---- startup ----------------------------------------------------------------------------------

/** Load the queue from the last session. Anything that was running when the page died becomes "interrupted". */
export async function restoreQueue() {
  if (useQueueStore.getState().loaded) return;
  const saved = await persist.loadIndex();
  const restored: JobMeta[] = [];
  for (const j of saved) {
    let job: JobMeta = { ...j, settings: normalizeSettings(j.settings) };
    if (j.status === "running") {
      job = { ...job, status: "interrupted", error: "The page closed or crashed while this was exporting. Retry to start it again." };
    }
    if (job.status === "done" && job.result?.opfsName && opfsSupported() && !(await readExport(job.result.opfsName))) {
      continue; // the file was cleared from browser storage
    }
    if (job.status === "done" && !job.result?.opfsName) continue; // real-time results only lived in memory
    restored.push(job);
  }
  useQueueStore.setState({ jobs: restored, loaded: true });
  saveIndexSoon();
  void pump(); // jobs that were still waiting carry on
}

/** Test helper. */
export function _resetQueueForTests() {
  runtime.clear();
  useQueueStore.setState({ jobs: [], loaded: false });
  void usePlayerStore;
}
