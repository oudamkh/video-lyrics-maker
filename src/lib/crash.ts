/**
 * Unclean-shutdown detection. Each tab writes a heartbeat; a normal close marks its record clean.
 * A record that is neither clean nor recent means that tab died (crash, killed by the OS, power loss).
 * The storage and clock are injected so the logic is testable.
 */
export interface KV {
  length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const PREFIX = "lvs:session:";
export const HEARTBEAT_MS = 5000;
/** A heartbeat older than this means the tab is gone. */
export const STALE_MS = HEARTBEAT_MS * 3;

interface Record_ {
  started: number;
  beat: number;
  clean: boolean;
}

function records(store: KV): [string, Record_][] {
  const out: [string, Record_][] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k || !k.startsWith(PREFIX)) continue;
    try {
      out.push([k, JSON.parse(store.getItem(k) as string) as Record_]);
    } catch {
      out.push([k, { started: 0, beat: 0, clean: false }]);
    }
  }
  return out;
}

export interface CrashReport {
  crashed: boolean;
  /** when the dead session last showed signs of life */
  lastSeen: number | null;
}

/** Look at what earlier sessions left behind, clear it away, and report whether any of them died. */
export function detectCrash(store: KV, now = Date.now()): CrashReport {
  let lastSeen: number | null = null;
  for (const [k, r] of records(store)) {
    if (!r.clean && now - r.beat > STALE_MS) lastSeen = Math.max(lastSeen ?? 0, r.beat);
    if (r.clean || now - r.beat > STALE_MS) store.removeItem(k); // keep other live tabs' records
  }
  return { crashed: lastSeen !== null, lastSeen };
}

/** Start this tab's heartbeat. Returns a function that marks the session cleanly closed. */
export function startHeartbeat(store: KV, id: string, now: () => number = Date.now) {
  const key = PREFIX + id;
  const started = now();
  const write = (clean: boolean) => {
    try {
      store.setItem(key, JSON.stringify({ started, beat: now(), clean } satisfies Record_));
    } catch {
      /* storage full or blocked: crash detection just doesn't work */
    }
  };
  write(false);
  return { beat: () => write(false), close: () => write(true) };
}
