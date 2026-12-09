import { idbGet, idbSet } from "@/lib/project/idb";

export interface LoggedError {
  at: number;
  source: string;
  message: string;
  stack?: string;
}

const KEY = "diag:errors";
const MAX = 50;
let memory: LoggedError[] = [];
let installed = false;

const NOISE = /ResizeObserver loop|ERR_NAME_NOT_RESOLVED|Script error\.?$/;

export function logError(source: string, err: unknown) {
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
  if (NOISE.test(e.message)) return;
  memory = [...memory, { at: Date.now(), source, message: e.message, stack: e.stack?.split("\n").slice(0, 6).join("\n") }].slice(-MAX);
  void idbSet(KEY, memory);
}

export function recentErrors(): LoggedError[] {
  return memory;
}

/** Catch anything the React tree doesn't: event handlers, promises, workers. Also loads errors from last time. */
export function installGlobalErrorHandlers() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  void idbGet<LoggedError[]>(KEY).then((saved) => {
    if (Array.isArray(saved)) memory = [...saved, ...memory].slice(-MAX);
  });
  window.addEventListener("error", (e) => logError("window", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => logError("promise", e.reason));
}

/** Plain-text report a person can paste into a bug report. Contains no lyrics or file contents. */
export function diagnosticsReport(extra: Record<string, unknown> = {}): string {
  const lines = [
    `Lyrics Video Studio diagnostics · ${new Date().toISOString()}`,
    `User agent: ${typeof navigator !== "undefined" ? navigator.userAgent : "n/a"}`,
    ...Object.entries(extra).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`),
    "",
    `Recent errors (${memory.length}):`,
    ...memory.map((e) => `- ${new Date(e.at).toISOString()} [${e.source}] ${e.message}${e.stack ? "\n    " + e.stack.replaceAll("\n", "\n    ") : ""}`),
  ];
  return lines.join("\n");
}
