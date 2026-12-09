"use client";

import { useEffect, useState } from "react";
import { Download, Play, RotateCcw, Trash2, X } from "lucide-react";
import { cancelJob, clearFinished, downloadJob, getJobFile, removeJob, retryJob, useQueueStore } from "@/lib/queue/queue";
import type { JobMeta } from "@/lib/queue/types";
import { formatClock } from "@/lib/time";

const STATUS: Record<JobMeta["status"], string> = {
  queued: "Waiting",
  running: "Exporting",
  done: "Ready",
  failed: "Failed",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
};

const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(1)} MB`);

function Row({ job, onPreview }: { job: JobMeta; onPreview: (id: string) => void }) {
  const pct = Math.round(job.progress * 100);
  const s = job.settings;
  const btn = "flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised sm:min-h-0";
  const canFallback = job.status === "failed" && s.engine === "studio" && ["no-video-encoder", "no-audio-encoder", "unsupported"].includes(job.errorCode ?? "");

  return (
    <li className="space-y-2 rounded-lg border border-line p-3" data-testid="job" data-status={job.status}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{job.title}</p>
          <p className="tnum text-xs text-mute">
            {job.width}×{job.height} · {s.fps} fps · {s.format.toUpperCase()} · {s.engine === "studio" ? `${(job.result?.stats?.video.codec ?? s.codec).toUpperCase().replace("AVC", "H.264")}` : "Compat"}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
            job.status === "done" ? "bg-emerald-400/15 text-emerald-200" : job.status === "failed" || job.status === "interrupted" ? "bg-red-400/15 text-red-200" : "bg-raised text-mute"
          }`}
        >
          {STATUS[job.status]}
        </span>
      </div>

      {job.status === "running" && (
        <>
          <div role="progressbar" aria-label={`Export progress for ${job.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-raised">
            <div className="h-full bg-stage" style={{ width: `${pct}%` }} />
          </div>
          <p className="tnum text-xs text-mute">
            {pct}%{job.speedX && s.engine === "studio" ? ` · ${job.speedX.toFixed(1)}× real time` : ""}
            {job.etaSec !== undefined && job.etaSec > 0 ? ` · about ${formatClock(job.etaSec)} left` : ""}
            {s.engine === "compat" ? " · keep this tab in front" : ""}
          </p>
        </>
      )}

      {job.status === "done" && job.result && (
        <div className="space-y-1">
          <p className="tnum text-xs text-mute">
            {mb(job.result.size)} · {formatClock(job.result.durationSec)}
            {job.result.stats && ` · ${job.result.stats.frames} frames at ${job.result.stats.fps} fps in ${formatClock(job.result.stats.wallMs / 1000)} (${job.result.stats.speedX.toFixed(1)}× real time)`}
          </p>
          {job.result.stats && (
            <p className="tnum text-xs text-mute" data-testid="stats">
              {job.result.stats.video.profile} · {job.result.stats.video.acceleration === "prefer-software" ? "software" : job.result.stats.video.acceleration === "prefer-hardware" ? "hardware preferred" : "browser's choice"} ·{" "}
              {job.result.stats.smoothingSamples > 1 ? `${job.result.stats.smoothingSamples}× motion smoothing` : "no motion smoothing"} · {job.result.stats.skipped} frames reused
              {job.result.stats.audio.passthrough ? " · original audio kept untouched" : ` · audio ${job.result.stats.audio.codec}`}
            </p>
          )}
          {job.result.stats?.verification && (
            <p role="status" data-testid="verification" className={`text-xs ${job.result.stats.verification.ok ? "text-emerald-200" : "text-stage"}`}>
              {job.result.stats.verification.ok
                ? `Checked: ${job.result.stats.verification.checked} frames decoded from the file match the renderer (lowest ${job.result.stats.verification.minPsnr.toFixed(0)} dB), each on its own frame number${job.result.stats.verification.avDriftMs !== null ? `; audio ends ${Math.abs(job.result.stats.verification.avDriftMs).toFixed(0)} ms ${job.result.stats.verification.avDriftMs > 0 ? "after" : "before"} the video` : ""}.`
                : `The check found a problem: ${job.result.stats.verification.note ?? (job.result.stats.verification.frameAccurate ? `a frame differs from the renderer (${job.result.stats.verification.minPsnr.toFixed(0)} dB)` : "a frame doesn't match its frame number")}. Try the software encoder or another codec.`}
            </p>
          )}
        </div>
      )}
      {job.status === "done" && job.result?.interrupted && (
        <p role="status" className="text-xs text-stage">The tab was in the background while recording, so some frames may repeat.</p>
      )}
      {job.error && <p role="alert" className="text-xs text-red-200">{job.error}</p>}

      <div className="flex flex-wrap gap-2">
        {job.status === "done" && (
          <>
            <button type="button" className={`${btn} bg-stage text-ink hover:brightness-110`} onClick={() => void downloadJob(job.id)}>
              <Download aria-hidden className="size-4" /> Download
            </button>
            <button type="button" className={btn} onClick={() => onPreview(job.id)}>
              <Play aria-hidden className="size-4" /> Preview
            </button>
          </>
        )}
        {(job.status === "running" || job.status === "queued") && (
          <button type="button" className={btn} onClick={() => cancelJob(job.id)}>
            <X aria-hidden className="size-4" /> Cancel
          </button>
        )}
        {(job.status === "failed" || job.status === "cancelled" || job.status === "interrupted") && (
          <button type="button" className={btn} onClick={() => retryJob(job.id)}>
            <RotateCcw aria-hidden className="size-4" /> Retry
          </button>
        )}
        {canFallback && (
          <button type="button" className={btn} onClick={() => retryJob(job.id, { engine: "compat" })}>
            Use the compatibility recorder (not frame-exact)
          </button>
        )}
        {job.status !== "running" && (
          <button type="button" className={`${btn} hover:!text-red-300`} onClick={() => void removeJob(job.id)} aria-label={`Remove ${job.title}`}>
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </li>
  );
}

export function QueueList() {
  const jobs = useQueueStore((s) => s.jobs);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let made: string | null = null;
    let off = false;
    if (previewId) {
      void getJobFile(previewId).then((f) => {
        if (f && !off) {
          made = URL.createObjectURL(f);
          setUrl(made);
        }
      });
    } else setUrl(null);
    return () => {
      off = true;
      if (made) URL.revokeObjectURL(made); // don't hold finished videos in memory
    };
  }, [previewId]);

  if (jobs.length === 0) return <p className="text-sm text-mute">Nothing in the queue yet.</p>;
  const finished = jobs.some((j) => ["done", "failed", "cancelled", "interrupted"].includes(j.status));

  return (
    <div className="space-y-3">
      <div className="flex items-center">
        <h3 className="mr-auto text-sm font-semibold">Queue</h3>
        {finished && (
          <button type="button" onClick={() => void clearFinished()} className="text-sm text-mute hover:text-text">
            Clear finished
          </button>
        )}
      </div>
      {url && <video src={url} controls playsInline className="max-h-72 w-full rounded-md bg-black" />}
      <ul className="space-y-2">
        {[...jobs].reverse().map((j) => (
          <Row key={j.id} job={j} onPreview={setPreviewId} />
        ))}
      </ul>
    </div>
  );
}
