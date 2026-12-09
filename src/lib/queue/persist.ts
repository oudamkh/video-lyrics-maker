import { idbDel, idbGet, idbSet } from "@/lib/project/idb";
import type { ExportSettings, JobMeta, JobSnapshot } from "./types";

const INDEX = "queue:index";
const jobKey = (id: string) => `queue:job:${id}`;
const mediaKey = (k: string) => `queue:media:${k}`;

/** Same file (name, size, date) → same key, so queuing five exports of one song stores the song once. */
export function fingerprint(f: Blob & { name?: string; lastModified?: number }): string {
  return `${f.name ?? "blob"}|${f.size}|${f.lastModified ?? 0}`;
}

export async function saveIndex(jobs: JobMeta[]) {
  return idbSet(INDEX, jobs);
}

export async function loadIndex(): Promise<JobMeta[]> {
  const v = await idbGet<unknown>(INDEX);
  return Array.isArray(v) ? (v as JobMeta[]) : [];
}

export async function saveJob(id: string, data: { snapshot: JobSnapshot; settings: ExportSettings }) {
  return idbSet(jobKey(id), data);
}

export async function loadJob(id: string) {
  return idbGet<{ snapshot: JobSnapshot; settings: ExportSettings }>(jobKey(id));
}

export async function deleteJob(id: string) {
  await idbDel(jobKey(id));
}

export async function putMedia(key: string, blob: Blob) {
  if ((await idbGet<Blob>(mediaKey(key))) === undefined) await idbSet(mediaKey(key), blob);
}

export async function getMedia(key: string | null): Promise<Blob | null> {
  if (!key) return null;
  return (await idbGet<Blob>(mediaKey(key))) ?? null;
}

export async function deleteMedia(key: string) {
  await idbDel(mediaKey(key));
}
