/** A small in-memory ring buffer of errors, so a crash screen can offer "copy details". */
interface Entry {
  at: number;
  scope: string;
  message: string;
  stack?: string;
}

const MAX = 50;
const entries: Entry[] = [];

export function logError(scope: string, err: unknown, extra?: string) {
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
  entries.push({ at: Date.now(), scope, message: e.message, stack: [e.stack, extra].filter(Boolean).join("\n") });
  if (entries.length > MAX) entries.shift();
  console.error(`[${scope}]`, err);
}

export function recentErrors(): readonly Entry[] {
  return entries;
}

export function formatReport(): string {
  const nav = typeof navigator === "undefined" ? null : navigator;
  const head = [
    "Lyrics Video Studio diagnostics",
    `Time: ${new Date().toISOString()}`,
    `Agent: ${nav?.userAgent ?? "unknown"}`,
    `Memory (GB, approx.): ${(nav as { deviceMemory?: number } | null)?.deviceMemory ?? "unknown"}`,
    "",
  ];
  const body = entries.length
    ? entries.map((x) => `[${new Date(x.at).toISOString()}] ${x.scope}: ${x.message}\n${x.stack ?? ""}`)
    : ["No errors recorded."];
  return [...head, ...body].join("\n");
}

/** Mount once. Records uncaught errors and unhandled promise rejections. */
export function installGlobalHandlers(): () => void {
  const onError = (e: ErrorEvent) => logError("window", e.error ?? e.message);
  const onRejection = (e: PromiseRejectionEvent) => logError("promise", e.reason ?? "Unhandled rejection");
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
