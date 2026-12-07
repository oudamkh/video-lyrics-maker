import { useSessionStore } from "@/store/session-store";
import { exportProjectFile, downloadBlob, importProjectFile, type LoadedProject } from "./file";
import { idbDel, idbGet, idbSet } from "./idb";
import { projectSchema } from "./schema";
import { applyProject, resetProject, snapshot } from "./serialize";

const KEYS = { project: "project", audio: "audio", background: "background" } as const;
const set = useSessionStore.setState;

// What's already in IndexedDB, so unchanged media isn't rewritten on every edit.
let storedAudio: File | null = null;
let storedBackground: File | null = null;

const toFile = (v: Blob | undefined, name: string, type: string): File | null =>
  !v ? null : v instanceof File ? v : new File([v], name, { type });

/** Write the current project. Media is only rewritten when it changed. */
export async function persist(): Promise<boolean> {
  const { data, audio, background } = snapshot();
  let ok = await idbSet(KEYS.project, data);

  if (audio !== storedAudio) {
    if (audio) ok = (await idbSet(KEYS.audio, audio)) && ok;
    else await idbDel(KEYS.audio);
    storedAudio = audio;
  }
  if (background !== storedBackground) {
    if (background) ok = (await idbSet(KEYS.background, background)) && ok;
    else await idbDel(KEYS.background);
    storedBackground = background;
  }
  return ok;
}

async function loadSaved(): Promise<LoadedProject | null> {
  const parsed = projectSchema.safeParse(await idbGet<unknown>(KEYS.project));
  if (!parsed.success) return null;
  const { data } = parsed;
  const audio = data.audio ? toFile(await idbGet<Blob>(KEYS.audio), data.audio.fileName, data.audio.mime) : null;
  const background = data.background.fileName
    ? toFile(await idbGet<Blob>(KEYS.background), data.background.fileName, data.background.mime ?? "")
    : null;
  return { data, audio, background };
}

async function clearSaved() {
  await Promise.all([idbDel(KEYS.project), idbDel(KEYS.audio), idbDel(KEYS.background)]);
  storedAudio = null;
  storedBackground = null;
}

/** On startup: is there a saved session to offer back? */
export async function checkForSavedSession() {
  const saved = await loadSaved();
  if (saved && (saved.data.lines.length > 0 || saved.audio)) {
    set({
      phase: "prompt",
      saved: { title: saved.data.title ?? null, savedAt: saved.data.savedAt, lineCount: saved.data.lines.length },
    });
  } else {
    set({ phase: "ready" });
  }
}

export async function resumeSession() {
  set({ busy: true, error: null });
  try {
    const saved = await loadSaved();
    if (saved) {
      await applyProject(saved.data, saved.audio, saved.background);
      storedAudio = saved.audio;
      storedBackground = saved.background;
    }
  } catch {
    set({ error: "Couldn't restore the saved session." });
  }
  set({ phase: "ready", saved: null, busy: false });
}

export async function discardSession() {
  await clearSaved();
  set({ phase: "ready", saved: null, status: "idle", lastSavedAt: null });
}

export async function newProject() {
  resetProject();
  await clearSaved();
  set({ status: "idle", lastSavedAt: null, error: null });
}

export async function openProjectFile(file: File) {
  set({ busy: true, error: null });
  try {
    const loaded = await importProjectFile(file);
    await applyProject(loaded.data, loaded.audio, loaded.background);
    set({ phase: "ready", saved: null });
  } catch (e) {
    set({ error: e instanceof Error ? e.message : "Couldn't open that file." });
  }
  set({ busy: false });
}

export async function saveProjectFile() {
  set({ busy: true, error: null });
  try {
    const { blob, name } = await exportProjectFile();
    downloadBlob(blob, name);
  } catch {
    set({ error: "Couldn't create the project file." });
  }
  set({ busy: false });
}
