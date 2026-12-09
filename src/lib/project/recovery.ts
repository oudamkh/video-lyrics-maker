/**
 * Crash and multi-tab protection for autosave.
 *
 * - One tab at a time is the "primary" and may autosave (a Web Lock, with a heartbeat fallback
 *   where locks aren't available). A second tab edits normally but doesn't write, so two tabs can't
 *   overwrite each other's session.
 * - A flag set while the primary tab is alive and cleared on a clean close. If it's still there at
 *   the next start, the last session ended unexpectedly (a crash, a killed tab, a dead battery).
 */
const LOCK = "lyrics-video-studio-editor";
const ALIVE_KEY = "lvs:alive";
const BEAT_MS = 5000;

export type EditorRole = "primary" | "secondary";

interface Alive {
  id: string;
  t: number;
}

const tabId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

function readAlive(): Alive | null {
  try {
    const raw = localStorage.getItem(ALIVE_KEY);
    return raw ? (JSON.parse(raw) as Alive) : null;
  } catch {
    return null;
  }
}
const writeAlive = () => {
  try {
    localStorage.setItem(ALIVE_KEY, JSON.stringify({ id: tabId, t: Date.now() } satisfies Alive));
  } catch {
    /* storage blocked */
  }
};
const clearAlive = () => {
  try {
    const cur = readAlive();
    if (!cur || cur.id === tabId) localStorage.removeItem(ALIVE_KEY);
  } catch {
    /* storage blocked */
  }
};

const hasLocks = () => typeof navigator !== "undefined" && "locks" in navigator;

/** Holds the lock for the life of the page. `onLost` runs if another tab takes it over. */
function holdLock(opts: LockOptions, onLost: () => void): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.locks
      .request(LOCK, opts, (lock) => {
        if (!lock) {
          resolve(false);
          return;
        }
        resolve(true);
        return new Promise<void>(() => {}); // never settles: held until the page goes away
      })
      .catch(onLost); // a stolen lock rejects the held request
  });
}

let started: Promise<{ role: EditorRole; crashed: boolean }> | null = null;

/** Safe to call more than once (React StrictMode runs effects twice in development). */
export function startRecovery(onLost: () => void) {
  started ??= (async () => {
    const prev = readAlive();

    if (hasLocks()) {
      if (!(await holdLock({ ifAvailable: true }, onLost))) return { role: "secondary" as const, crashed: false };
    } else if (prev && prev.id !== tabId && Date.now() - prev.t < BEAT_MS * 3) {
      return { role: "secondary" as const, crashed: false }; // heartbeat is fresh: another tab is alive
    }

    const crashed = prev !== null && prev.id !== tabId;
    beginHeartbeat();
    return { role: "primary" as const, crashed };
  })();
  return started;
}

/** "Use this tab instead": takes the lock from whichever tab holds it. */
export async function stealEditorRole(onLost: () => void): Promise<boolean> {
  if (hasLocks()) {
    const ok = await holdLock({ steal: true }, onLost);
    if (ok) beginHeartbeat();
    return ok;
  }
  beginHeartbeat();
  return true;
}

let beating = false;
function beginHeartbeat() {
  if (beating) return;
  beating = true;
  writeAlive();
  setInterval(writeAlive, BEAT_MS);
  // pagehide is the reliable "closing" event on phones; visibilitychange alone isn't a close
  window.addEventListener("pagehide", clearAlive);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) writeAlive(); // came back from the back/forward cache
  });
}
