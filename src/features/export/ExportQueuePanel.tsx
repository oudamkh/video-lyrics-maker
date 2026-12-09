"use client";

import { useEffect, useState } from "react";
import { Download, Share2, Trash2 } from "lucide-react";
import { canShareFiles, cancelJob, downloadResult, getResultBlob, removeJob, retryJob, shareResult } from "@/lib/export/queue";
import type { JobRecord } from "@/lib/export/queue-core";
import { formatClock } from "@/lib/time";
import { useExportQueue } from "@/store/export-queue-store";

const btn = "rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-40";
const note = "rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm";

function ResultPreview({ id }: Readonly<{ id: string }>) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  // Loaded on demand and released on close, so a finished video isn't held in memory.
  useEffect(() => {
    let made: string | null = null;
    let stale = false;
    void getResultBlob(id).then((b) => {
      if (stale) return;
      if (!b) return setMissing(true);
      made = URL.createObjectURL(b);
      setUrl(made);
    });
    return () => {
      stale = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);

  if (missing) return <p className="text-sm text-mute">The saved video couldn't be opened.</p>;
  return url ? <video src={url} controls className="max-h-64 w-full rounded-md bg-black" /> : null;
}

function JobRow({ job }: Readonly<{ job: JobRecord }>) {
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const r = job.result;
  const canShare = canShareFiles();

  return (
    <li className="space-y-2 rounded-xl border border-line bg-ink p-3">
      <div className="flex items-baseline gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{job.title}</p>
        <p className="tnum shrink-0 text-xs text-mute">{job.label}</p>
      </div>

      {job.status === "queued" && (
        <div className="flex items-center gap-2">
          <p className="mr-auto text-sm text-mute">Waiting for the current export to finish.</p>
          <button type="button" className={btn} onClick={() => cancelJob(job.id)}>
            Cancel
          </button>
        </div>
      )}

      {job.status === "running" && (
        <div className="space-y-2">
          <div
            role="progressbar"
            aria-label={`Export progress for ${job.title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(job.progress * 100)}
            className="h-2 overflow-hidden rounded-full bg-raised"
          >
            <div className="h-full bg-stage" style={{ width: `${job.progress * 100}%` }} />
          </div>
          <div className="flex items-center gap-2">
            <p className="tnum mr-auto text-sm text-mute">
              Recording {formatClock(job.elapsed)} of {formatClock(job.total)}
            </p>
            <button type="button" className={btn} onClick={() => cancelJob(job.id)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {job.status === "done" && r && (
        <div className="space-y-2">
          <p className="tnum text-sm text-mute">
            {r.width}×{r.height} · {r.ext.toUpperCase()} · {(r.bytes / 1e6).toFixed(1)} MB · {formatClock(r.durationSec)}
            {r.watermarked ? " · watermarked" : ""}
          </p>
          {r.achievedFps < job.opts.fps * 0.92 && (
            <p role="status" className={note}>
              This computer drew about {Math.round(r.achievedFps)} frames per second while recording, below the{" "}
              {job.opts.fps} you chose. For a smoother video, export again at a lower size or frame rate.
            </p>
          )}
          {r.interrupted && (
            <p role="status" className={note}>
              This tab was in the background for about {Math.max(1, Math.round(r.pausedSec))} s. The recording paused
              while you were away and carried on after, so the video should still be in sync.
            </p>
          )}
          {job.persisted === false && (
            <p role="status" className={note}>
              Your browser had no room to keep this video, so it's only held until you close the page. Download it now.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110"
              onClick={async () => setMessage((await downloadResult(job.id)) ? null : "The saved video couldn't be found.")}
            >
              <Download aria-hidden className="size-4" />
              Download
            </button>
            {canShare && (
              <button
                type="button"
                className={`${btn} flex items-center gap-2`}
                onClick={async () => {
                  const res = await shareResult(job.id);
                  setMessage(
                    res === "unsupported"
                      ? "Sharing isn't available for this file here. Use Download."
                      : res === "missing"
                        ? "The saved video couldn't be found."
                        : null,
                  );
                }}
              >
                <Share2 aria-hidden className="size-4" />
                Share or save
              </button>
            )}
            <button type="button" className={btn} aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
              {preview ? "Hide preview" : "Preview"}
            </button>
            <button type="button" className={`${btn} ml-auto`} onClick={() => removeJob(job.id)} aria-label={`Remove ${job.title}`}>
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
          {preview && <ResultPreview id={job.id} />}
          {message && (
            <p role="status" className="text-sm text-mute">
              {message}
            </p>
          )}
        </div>
      )}

      {(job.status === "error" || job.status === "cancelled" || job.status === "interrupted") && (
        <div className="space-y-2">
          {job.status === "error" && job.error && (
            <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
              {job.error.message}
            </p>
          )}
          {job.status === "cancelled" && <p className="text-sm text-mute">Cancelled.</p>}
          {job.status === "interrupted" && (
            <p className="text-sm text-mute">
              This export was interrupted when the page closed. Running it again uses the project that's open now.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {job.status === "error" && job.error?.recovery && (
              <button
                type="button"
                className="rounded-lg bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110"
                onClick={() => retryJob(job.id, job.error?.recovery?.patch)}
              >
                {job.error.recovery.label}
              </button>
            )}
            <button type="button" className={btn} onClick={() => retryJob(job.id)}>
              {job.status === "error" ? "Retry as is" : "Run again"}
            </button>
            <button type="button" className={`${btn} ml-auto`} onClick={() => removeJob(job.id)} aria-label={`Remove ${job.title}`}>
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function ExportQueuePanel() {
  const jobs = useExportQueue((s) => s.jobs);
  if (jobs.length === 0) return null;
  return (
    <section aria-label="Export queue" className="space-y-2">
      <h3 className="text-sm font-semibold">Queue</h3>
      <ul className="space-y-2">
        {jobs.map((j) => (
          <JobRow key={j.id} job={j} />
        ))}
      </ul>
    </section>
  );
}
