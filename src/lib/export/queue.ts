import { logError } from "@/lib/diagnostics";
import { safeFileName } from "@/lib/filename";
import { downloadBlob } from "@/lib/project/file";
import { idbDel, idbGet, idbSet } from "@/lib/project/idb";
import { useExportQueue } from "@/store/export-queue-store";
import { unlockAudio } from "./audio-context";
import { clearDecodeCache } from "./decode-cache";
import { suggestRecovery, toExportError } from "./errors";
import { startExport, type ExportJob, type ExportOptions } from "./exporter";
import { snapshotJob } from "./job";
import { isJobRecord, jobLabel, nextQueued, pruneFinished, recoverAfterReload, type JobRecord } from "./queue-core";

/**
 * Background rendering queue. Jobs record one at a time (recording is real time and uses the
 * encoder), but you can queue several, keep editing, and close the dialog. Finished videos are
 * written to IndexedDB, which browsers keep on disk, so they don't sit in memory and they survive
 * a reload.
 */
const QUEUE_KEY = "export-queue";
const FINISHED_KEEP = 3;
const blobKey = (id: string) => `export-blob:${id}`;

const pending = new Map<string, { job: ExportJob; opts: ExportOptions }>();
const memoryBlobs = new Map<string, Blob>(); // only when IndexedDB refused the file
let active: { id: string; cancel: () => void } | null = null;
let initStarted = false;

const q = () => useExportQueue.getState();
const persistQueue = () => void idbSet(QUEUE_KEY, q().jobs);

/** Call from a click or tap handler: it unlocks audio for the whole queue (needed on iOS). */
export function enqueue(job: ExportJob, opts: ExportOptions, title: string): string {
  unlockAudio();
  const id = crypto.randomUUID();
  pending.set(id, { job, opts });
  q().add({
    id,
    title,
    createdAt: Date.now(),
    status: "queued",
    progress: 0,
    elapsed: 0,
    total: 0,
    aspect: job.aspect,
    opts,
    label: jobLabel(opts, job.aspect),
  });
  persistQueue();
  pump();
  return id;
}

function pump() {
  if (active) return;
  const rec = nextQueued(q().jobs);
  if (!rec) {
    clearDecodeCache(); // idle: give the decoded song's memory back
    return;
  }
  const p = pending.get(rec.id);
  if (!p) {
    q().patch(rec.id, { status: "error", error: { code: "unknown", message: "This job's project data is gone. Add it again." } });
    persistQueue();
    return pump();
  }
  void runJob(rec, p);
}

async function runJob(rec: JobRecord, p: { job: ExportJob; opts: ExportOptions }) {
  const { id } = rec;
  q().patch(id, { status: "running", progress: 0, elapsed: 0, error: undefined });
  persistQueue();

  let lastPush = 0;
  const handle = startExport(p.job, p.opts, {
    mount: q().mount,
    onProgress: (t, all) => {
      const now = performance.now();
      if (t < all && now - lastPush < 200) return; // the screen needn't update every frame
      lastPush = now;
      q().patch(id, { progress: all ? t / all : 0, elapsed: t, total: all });
    },
  });
  active = { id, cancel: handle.cancel };

  try {
    const res = await handle.result;
    const filename = `${safeFileName(rec.title)}-${rec.opts.shortSide}p.${res.ext}`;
    const saved = await idbSet(blobKey(id), res.blob);
    if (!saved) memoryBlobs.set(id, res.blob);
    q().patch(id, {
      status: "done",
      progress: 1,
      total: res.durationSec,
      persisted: saved,
      result: {
        filename,
        ext: res.ext,
        mime: res.blob.type,
        bytes: res.blob.size,
        width: res.width,
        height: res.height,
        durationSec: res.durationSec,
        achievedFps: res.achievedFps,
        interrupted: res.interrupted,
        pausedSec: res.pausedSec,
        watermarked: res.watermarked,
      },
    });
    pending.delete(id); // a finished job no longer needs its source files
    const { jobs, dropped } = pruneFinished(q().jobs, FINISHED_KEEP);
    if (dropped.length) {
      q().setJobs(jobs);
      for (const d of dropped) {
        memoryBlobs.delete(d);
        void idbDel(blobKey(d));
      }
    }
  } catch (e) {
    const err = toExportError(e);
    if (err.code === "cancelled") {
      q().patch(id, { status: "cancelled" });
      pending.delete(id);
    } else {
      logError("export", err);
      q().patch(id, {
        status: "error",
        error: { code: err.code, message: err.message, recovery: suggestRecovery(err.code, p.opts) },
      });
    }
  } finally {
    active = null;
    persistQueue();
    pump();
  }
}

export function cancelJob(id: string) {
  const rec = q().jobs.find((j) => j.id === id);
  if (!rec) return;
  if (active?.id === id) active.cancel();
  else if (rec.status === "queued") {
    pending.delete(id);
    q().patch(id, { status: "cancelled" });
    persistQueue();
  }
}

export function removeJob(id: string) {
  if (active?.id === id) active.cancel();
  pending.delete(id);
  memoryBlobs.delete(id);
  void idbDel(blobKey(id));
  q().remove(id);
  persistQueue();
}

/**
 * Run a failed, cancelled or interrupted job again, optionally with lighter settings. If its data
 * was lost to a reload, it's rebuilt from the project that's open now.
 */
export function retryJob(id: string, patch: Partial<ExportOptions> = {}) {
  unlockAudio();
  const rec = q().jobs.find((j) => j.id === id);
  if (!rec || active?.id === id) return;
  const opts: ExportOptions = { ...rec.opts, ...patch };
  const job = pending.get(id)?.job ?? snapshotJob(rec.aspect);
  if (!job) {
    q().patch(id, { status: "error", error: { code: "unknown", message: "Add the song again, then retry." } });
    persistQueue();
    return;
  }
  pending.set(id, { job, opts });
  memoryBlobs.delete(id);
  void idbDel(blobKey(id));
  q().patch(id, {
    status: "queued",
    progress: 0,
    elapsed: 0,
    error: undefined,
    result: undefined,
    persisted: undefined,
    opts,
    label: jobLabel(opts, rec.aspect),
  });
  persistQueue();
  pump();
}

export async function getResultBlob(id: string): Promise<Blob | null> {
  return memoryBlobs.get(id) ?? (await idbGet<Blob>(blobKey(id))) ?? null;
}

export async function downloadResult(id: string): Promise<boolean> {
  const rec = q().jobs.find((j) => j.id === id);
  const blob = await getResultBlob(id);
  if (!rec?.result || !blob) return false;
  downloadBlob(blob, rec.result.filename);
  return true;
}

/** Phones: the share sheet saves to Photos or Files far more reliably than a download link. */
export function canShareFiles(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";
}

export async function shareResult(id: string): Promise<"shared" | "unsupported" | "missing" | "cancelled"> {
  const rec = q().jobs.find((j) => j.id === id);
  const blob = await getResultBlob(id);
  if (!rec?.result || !blob) return "missing";
  const file = new File([blob], rec.result.filename, { type: rec.result.mime });
  if (!navigator.canShare?.({ files: [file] })) return "unsupported";
  try {
    await navigator.share({ files: [file], title: rec.title });
    return "shared";
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError" ? "cancelled" : "unsupported";
  }
}

/** Mount once. Brings back the saved queue: finished videos stay, unfinished jobs become "interrupted". */
export async function initQueue() {
  if (initStarted) return;
  initStarted = true;
  const saved = await idbGet<unknown>(QUEUE_KEY);
  const restored = recoverAfterReload(Array.isArray(saved) ? saved.filter(isJobRecord) : []);

  const checked = await Promise.all(
    restored.map(async (j): Promise<JobRecord> => {
      if (j.status !== "done" || (await idbGet<Blob>(blobKey(j.id)))) return j;
      return { ...j, status: "error", error: { code: "unknown", message: "The saved video is no longer available." } };
    }),
  );
  const known = new Set(checked.map((j) => j.id));
  q().setJobs([...checked, ...q().jobs.filter((j) => !known.has(j.id))]);
  persistQueue();
}
