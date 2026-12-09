/// <reference lib="webworker" />
import { runEngine } from "./engine";
import { EngineError, type FromWorker, type ToWorker } from "./protocol";

let cancelled = false;
const post = (m: FromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === "cancel") {
    cancelled = true;
    return;
  }
  try {
    const result = await runEngine(m.job, {
      cancelled: () => cancelled,
      onProgress: (progress) => post({ type: "progress", progress }),
    });
    post({ type: "done", result });
  } catch (err) {
    post({
      type: "error",
      code: err instanceof EngineError ? err.code : "failed",
      message: err instanceof Error ? err.message : "The export failed.",
    });
  }
};
