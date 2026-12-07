import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { projectSchema, type ProjectData } from "./schema";
import { snapshot } from "./serialize";

export const PROJECT_EXT = ".lvs";
const ALLOWED = new Set(["project.json", "media/audio", "media/background"]);
const MAX_ENTRY_BYTES = 800e6;

const asBlobPart = (u: Uint8Array) => u as unknown as BlobPart;

/** A project file is a zip: project.json plus the original audio and background, stored as-is. */
export async function exportProjectFile(): Promise<{ blob: Blob; name: string }> {
  const { data, audio, background } = snapshot();
  const files: Zippable = { "project.json": strToU8(JSON.stringify(data)) };
  if (audio) files["media/audio"] = [new Uint8Array(await audio.arrayBuffer()), { level: 0 }];
  if (background) files["media/background"] = [new Uint8Array(await background.arrayBuffer()), { level: 0 }];

  const bytes = zipSync(files);
  const safe = (data.title ?? "lyric-video").replace(/[^\w\- ]+/g, "").trim() || "lyric-video";
  return { blob: new Blob([asBlobPart(bytes)], { type: "application/zip" }), name: `${safe}${PROJECT_EXT}` };
}

export interface LoadedProject {
  data: ProjectData;
  audio: File | null;
  background: File | null;
}

export async function importProjectFile(file: File): Promise<LoadedProject> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => ALLOWED.has(f.name) && f.originalSize < MAX_ENTRY_BYTES,
    });
  } catch {
    throw new Error("That file isn't a Lyrics Video Studio project.");
  }

  const raw = entries["project.json"];
  if (!raw) throw new Error("That file isn't a Lyrics Video Studio project.");

  let json: unknown;
  try {
    json = JSON.parse(strFromU8(raw));
  } catch {
    throw new Error("The project data in this file is damaged.");
  }
  const parsed = projectSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("This project file is damaged, or was made by a newer version of the app.");
  }
  const data = parsed.data;

  const audioBytes = entries["media/audio"];
  const bgBytes = entries["media/background"];
  return {
    data,
    audio:
      data.audio && audioBytes
        ? new File([asBlobPart(audioBytes)], data.audio.fileName, { type: data.audio.mime })
        : null,
    background:
      data.background.fileName && bgBytes
        ? new File([asBlobPart(bgBytes)], data.background.fileName, { type: data.background.mime ?? "" })
        : null,
  };
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
