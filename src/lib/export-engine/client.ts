import type { EngineJob, EngineProgress, EngineResult, FromWorker, ToWorker } from "./protocol";
import { EngineError } from "./protocol";

/** Runs one export in its own worker. The page stays responsive and the worker's memory is freed when it ends. */
export function startExport(job: EngineJob, onProgress: (p: EngineProgress) => void) {
  const worker = new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" });
  let killTimer: ReturnType<typeof setTimeout> | undefined;

  const result = new Promise<EngineResult>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === "progress") onProgress(m.progress);
      else if (m.type === "done") resolve(m.result);
      else reject(new EngineError(m.code as EngineError["code"], m.message));
    };
    // a worker that dies outright (out of memory, a bug) rejects instead of hanging the queue
    worker.onerror = (e) => reject(new EngineError("failed", e.message || "The export worker crashed."));
    worker.onmessageerror = () => reject(new EngineError("failed", "The export worker sent an unreadable message."));
    worker.postMessage({ type: "start", job } satisfies ToWorker);
  }).finally(() => {
    clearTimeout(killTimer);
    worker.terminate();
  });

  return {
    result,
    /** Ask nicely so the worker can delete its partial file, then make sure. */
    cancel() {
      worker.postMessage({ type: "cancel" } satisfies ToWorker);
      killTimer = setTimeout(() => worker.terminate(), 2000);
    },
  };
}
