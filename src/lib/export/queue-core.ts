import type { AspectKey } from "@/types/style";
import type { RecoverySuggestion } from "./errors";
import type { ExportOptions } from "./exporter";
import { QUALITIES } from "./formats";

export type JobStatus = "queued" | "running" | "done" | "error" | "cancelled" | "interrupted";

export interface JobResultMeta {
  filename: string;
  ext: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  durationSec: number;
  achievedFps: number;
  interrupted: boolean;
  pausedSec: number;
  watermarked: boolean;
}

/** The plain-data half of a job: what the screen shows and what's saved across reloads. */
export interface JobRecord {
  id: string;
  title: string;
  createdAt: number;
  status: JobStatus;
  progress: number;
  elapsed: number;
  total: number;
  aspect: AspectKey;
  opts: ExportOptions;
  label: string;
  error?: { code: string; message: string; recovery?: RecoverySuggestion | null };
  result?: JobResultMeta;
  /** the finished file is in IndexedDB (disk), not held in memory */
  persisted?: boolean;
}

export function jobLabel(opts: Pick<ExportOptions, "format" | "shortSide" | "fps">, aspect: AspectKey): string {
  const q = QUALITIES.find((x) => x.shortSide === opts.shortSide)?.label.split("·")[1]?.trim() ?? `${opts.shortSide}p`;
  return [q, `${opts.fps} fps`, opts.format.toUpperCase(), aspect].join(" · ");
}

/** The oldest waiting job, but only when nothing is running (exports record one at a time). */
export function nextQueued(jobs: readonly JobRecord[]): JobRecord | undefined {
  if (jobs.some((j) => j.status === "running")) return undefined;
  return jobs.filter((j) => j.status === "queued").sort((a, b) => a.createdAt - b.createdAt)[0];
}

/** After a reload or crash nothing is really running or waiting any more. */
export function recoverAfterReload(jobs: readonly JobRecord[]): JobRecord[] {
  return jobs.map((j) =>
    j.status === "queued" || j.status === "running"
      ? { ...j, status: "interrupted" as const, progress: 0, elapsed: 0 }
      : j,
  );
}

/** Keeps the newest `keep` finished videos; reports the rest so their stored files can be freed. */
export function pruneFinished(
  jobs: readonly JobRecord[],
  keep: number,
): { jobs: JobRecord[]; dropped: string[] } {
  const done = jobs.filter((j) => j.status === "done").sort((a, b) => b.createdAt - a.createdAt);
  const drop = new Set(done.slice(keep).map((j) => j.id));
  return { jobs: jobs.filter((j) => !drop.has(j.id)), dropped: [...drop] };
}

const STATUSES = new Set<JobStatus>(["queued", "running", "done", "error", "cancelled", "interrupted"]);

export function isJobRecord(v: unknown): v is JobRecord {
  const j = v as JobRecord;
  return (
    !!j &&
    typeof j.id === "string" &&
    typeof j.title === "string" &&
    typeof j.createdAt === "number" &&
    STATUSES.has(j.status) &&
    typeof j.opts === "object" &&
    j.opts !== null &&
    typeof j.opts.shortSide === "number" &&
    typeof j.aspect === "string"
  );
}
