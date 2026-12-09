import { resetHistory } from "@/lib/history";
import { useSessionStore } from "@/store/session-store";
import { exportProjectFile, downloadBlob, importProjectFile, type LoadedProject } from "./file";
import { idbDel, idbGet, idbSet } from "./idb";
import { parseProject } from "./migrate";
import { applyProject, resetProject, snapshot } from "./serialize";

const KEYS = { project: "project", prev: "project-prev", audio: "audio", background: "background" } as const;
/** Keep the previous autosave this long before replacing it, so a bad edit or a damaged write can be stepped back from. */
export const ROTATE_MS = 60_000;
let lastRotateAt = 0;
const set = useSessionStore.setState;

// What's already in IndexedDB, so unchanged media isn't rewritten on every edit.
let storedAudio: File | null = null;
let storedBackground: File | null = null;

const toFile = (v: Blob | undefined, name: string, type: string): File | null =>
  !v ? null : v instanceof File ? v : new File([v], name, { type });

/** Write the current project. Media is only rewritten when it changed. */
export async function persist(): Promise<boolean> {
  const { data, audio, background } = snapshot();
  if (Date.now() - lastRotateAt > ROTATE_MS) {
    const current = await idbGet<unknown>(KEYS.project);
    if (current && parseProject(current).ok) await idbSet(KEYS.prev, current);
    lastRotateAt = Date.now();
  }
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

/** The latest autosave, or the one before it if the latest is damaged. */
async function loadSaved(which: "latest" | "previous" = "latest"): Promise<(LoadedProject & { usedBackup: boolean }) | null> {
  let parsed = parseProject(await idbGet<unknown>(which === "latest" ? KEYS.project : KEYS.prev));
  let usedBackup = which === "previous";
  if (!parsed.ok && which === "latest") {
    parsed = parseProject(await idbGet<unknown>(KEYS.prev));
    usedBackup = true;
  }
  if (!parsed.ok) return null;
  const { data } = parsed;
  const audio = data.audio ? toFile(await idbGet<Blob>(KEYS.audio), data.audio.fileName, data.audio.mime) : null;
  const background = data.background.fileName
    ? toFile(await idbGet<Blob>(KEYS.background), data.background.fileName, data.background.mime ?? "")
    : null;
  return { data, audio, background, usedBackup };
}

async function clearSaved() {
  await Promise.all([idbDel(KEYS.project), idbDel(KEYS.prev), idbDel(KEYS.audio), idbDel(KEYS.background)]);
  lastRotateAt = 0;
  storedAudio = null;
  storedBackground = null;
}

/** On startup: is there a saved session to offer back? */
export async function checkForSavedSession() {
  const saved = await loadSaved();
  const lineCount = saved ? saved.data.tracks.reduce((n, t) => n + t.lines.length, 0) : 0;
  if (saved && (lineCount > 0 || saved.audio)) {
    set({
      phase: "prompt",
      saved: {
        title: saved.data.title ?? null,
        savedAt: saved.data.savedAt,
        lineCount,
        usedBackup: saved.usedBackup,
        hasPrevious: !saved.usedBackup && !!(await idbGet<unknown>(KEYS.prev)),
      },
    });
  } else {
    set({ phase: "ready" });
  }
}

export async function resumeSession(which: "latest" | "previous" = "latest") {
  set({ busy: true, error: null });
  try {
    const saved = await loadSaved(which);
    if (saved) {
      await applyProject(saved.data, saved.audio, saved.background);
      storedAudio = saved.audio;
      storedBackground = saved.background;
      resetHistory();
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
  resetHistory();
  await clearSaved();
  set({ status: "idle", lastSavedAt: null, error: null });
}

export async function openProjectFile(file: File) {
  set({ busy: true, error: null });
  try {
    const loaded = await importProjectFile(file);
    await applyProject(loaded.data, loaded.audio, loaded.background);
    resetHistory();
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

/** Used by error boundaries: put the editor back to the last good autosave. */
export async function recoverFromAutosave() {
  const saved = await loadSaved();
  if (saved) {
    await applyProject(saved.data, saved.audio, saved.background);
    storedAudio = saved.audio;
    storedBackground = saved.background;
    resetHistory();
  }
}

/** Test helper. */
export function _resetSessionForTests() {
  storedAudio = null;
  storedBackground = null;
  lastRotateAt = 0;
}
