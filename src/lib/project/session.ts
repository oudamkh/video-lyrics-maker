import { useSessionStore } from "@/store/session-store";
import { exportProjectFile, downloadBlob, importProjectFile, type LoadedProject } from "./file";
import { idbDel, idbGet, idbSet } from "./idb";
import { startRecovery, stealEditorRole } from "./recovery";
import { projectSchema } from "./schema";
import { applyProject, isEmptyProject, resetProject, snapshot } from "./serialize";

const KEYS = {
  project: "project",
  audio: "audio",
  background: "background",
  damaged: "project.damaged",
} as const;
const set = useSessionStore.setState;

// What's already in IndexedDB, so unchanged media isn't rewritten on every edit.
let storedAudio: File | null = null;
let storedBackground: File | null = null;
let lastJson = "";

const toFile = (v: Blob | undefined, name: string, type: string): File | null =>
  !v ? null : v instanceof File ? v : new File([v], name, { type });

/** Write the current project. Does nothing if neither the project nor its media changed. */
export async function persist(): Promise<boolean> {
  const { data, audio, background } = snapshot();
  const json = JSON.stringify({ ...data, savedAt: 0 });
  const mediaChanged = audio !== storedAudio || background !== storedBackground;
  if (json === lastJson && !mediaChanged) return true;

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
  lastJson = ok ? json : ""; // a failed write must be tried again even if nothing changed
  return ok;
}

async function loadSaved(): Promise<LoadedProject | null> {
  const raw = await idbGet<unknown>(KEYS.project);
  if (raw === undefined) return null;
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    // Don't let the next autosave silently overwrite something we couldn't read: set it aside.
    await idbSet(KEYS.damaged, raw);
    await idbDel(KEYS.project);
    set({
      damaged: true,
      notice:
        "A saved session couldn't be read, possibly because it came from a newer version of the app. A copy was set aside instead of being deleted.",
    });
    return null;
  }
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
  lastJson = "";
}

/** On startup: find out if this tab may autosave, whether the last run crashed, and what's saved. */
export async function bootstrapSession() {
  const { role, crashed } = await startRecovery(() => set({ role: "secondary" }));
  set({ role, crashed });
  if (role === "secondary") {
    set({ phase: "ready" }); // edit freely, but never write
    return;
  }
  await checkForSavedSession();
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

/** A second tab asks to become the one that autosaves. */
export async function takeOverSession() {
  const ok = await stealEditorRole(() => set({ role: "secondary" }));
  if (!ok) return;
  set({ role: "primary" });
  if (isEmptyProject()) {
    set({ phase: "checking" });
    await checkForSavedSession();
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
      const missing = [
        saved.data.audio && !saved.audio ? "song" : null,
        saved.data.background.fileName && !saved.background ? "background" : null,
      ].filter(Boolean);
      if (missing.length) {
        set({
          notice: `Your lyrics and style are back, but the ${missing.join(" and ")} file wasn't in the saved session (the browser may have been short of space). Add it again to carry on.`,
        });
      }
    }
  } catch {
    set({ error: "Couldn't restore the saved session." });
  }
  set({ phase: "ready", saved: null, busy: false, crashed: false });
}

export async function discardSession() {
  await clearSaved();
  set({ phase: "ready", saved: null, status: "idle", lastSavedAt: null, crashed: false });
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

export async function downloadDamagedBackup() {
  const raw = await idbGet<unknown>(KEYS.damaged);
  if (raw === undefined) return;
  downloadBlob(new Blob([JSON.stringify(raw)], { type: "application/json" }), "damaged-session.json");
}

export function dismissNotice() {
  set({ notice: null });
}
