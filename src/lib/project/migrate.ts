import { projectSchema, PROJECT_VERSION, type ProjectData } from "./schema";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * One step per version bump, oldest first. Each takes a project of version N and returns N+1.
 * Never edit an old step: files in the wild were written by it.
 */
const STEPS: Record<number, (p: Json) => Json> = {
  // v1 had one flat lyric list and one style. v2 holds any number of tracks.
  1: (p) => {
    const { lines, lrcMeta, style, ...rest } = p;
    return {
      ...rest,
      version: 2,
      tracks: [{ id: "main", name: "Lyrics", visible: true, lines: lines ?? [], lrcMeta: lrcMeta ?? {}, style: style ?? {} }],
      activeTrackId: "main",
    };
  },
};

export class ProjectVersionError extends Error {}

/** Bring any supported project up to the current version. Throws a readable error otherwise. */
export function migrateProject(raw: unknown): unknown {
  if (!isObj(raw) || typeof raw.version !== "number") {
    throw new ProjectVersionError("This file doesn't look like a project.");
  }
  if (raw.version > PROJECT_VERSION) {
    throw new ProjectVersionError(
      `This project was made by a newer version of the app (file version ${raw.version}, this app reads up to ${PROJECT_VERSION}).`,
    );
  }
  let cur: Json = raw;
  while ((cur.version as number) < PROJECT_VERSION) {
    const step = STEPS[cur.version as number];
    if (!step) throw new ProjectVersionError(`No upgrade path from project version ${cur.version}.`);
    cur = step(cur);
  }
  return cur;
}

export type ParseResult = { ok: true; data: ProjectData } | { ok: false; error: string };

/** Migrate, validate, and repair small inconsistencies (duplicate ids, a missing active track). */
export function parseProject(raw: unknown): ParseResult {
  let migrated: unknown;
  try {
    migrated = migrateProject(raw);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Unreadable project." };
  }
  const parsed = projectSchema.safeParse(migrated);
  if (!parsed.success) return { ok: false, error: "This project file is damaged." };

  const data = parsed.data;
  const seen = new Set<string>();
  const tracks = data.tracks.map((t, i) => {
    let id = t.id;
    while (seen.has(id)) id = `${t.id}-${i}-${seen.size}`;
    seen.add(id);
    return { ...t, id };
  });
  const activeTrackId = tracks.some((t) => t.id === data.activeTrackId) ? data.activeTrackId : tracks[0].id;
  return { ok: true, data: { ...data, tracks, activeTrackId } };
}
