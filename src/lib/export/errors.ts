import type { AudioQuality } from "./formats";

export type ExportErrorCode =
  | "unsupported"
  | "decode"
  | "background"
  | "audio-blocked"
  | "recorder"
  | "memory"
  | "cancelled"
  | "unknown";

export class ExportError extends Error {
  readonly code: ExportErrorCode;
  constructor(code: ExportErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ExportError";
    this.code = code;
  }
}

export class ExportCancelled extends ExportError {
  constructor() {
    super("cancelled", "Export cancelled");
  }
}

/** Turns whatever the browser threw into an ExportError with a code we can act on. */
export function toExportError(e: unknown): ExportError {
  if (e instanceof ExportError) return e;
  const name = e instanceof Error ? e.name : "";
  const msg = e instanceof Error ? e.message : String(e);
  if (name === "QuotaExceededError" || e instanceof RangeError || /out of memory|allocation failed/i.test(msg)) {
    return new ExportError("memory", "The device ran out of memory while exporting.", { cause: e });
  }
  if (name === "EncodingError" || name === "NotSupportedError" || /recorder|encoder|encoding/i.test(msg)) {
    return new ExportError("recorder", "The browser's video encoder stopped.", { cause: e });
  }
  return new ExportError("unknown", msg || "The export failed.", { cause: e });
}

export interface RecoveryPatch {
  shortSide?: number;
  fps?: number;
  audioQuality?: AudioQuality;
}
export interface RecoverySuggestion {
  label: string;
  patch: RecoveryPatch;
}

const QUALITY_LABEL: Record<number, string> = { 720: "720p", 1080: "1080p", 1440: "1440p", 2160: "4K" };
const SIZE_STEPS = [2160, 1440, 1080, 720];

/**
 * What to offer after a failure. Heavy settings are stepped down one notch at a time: frame rate
 * first when it's above 30, then size. Returns null when there's nothing lighter to try.
 */
export function suggestRecovery(
  code: ExportErrorCode,
  cur: { shortSide: number; fps: number; audioQuality: AudioQuality },
): RecoverySuggestion | null {
  if (code === "audio-blocked") return { label: "Try again", patch: {} };
  if (code !== "memory" && code !== "recorder" && code !== "unknown") return null;

  if (cur.fps > 30) {
    return { label: "Retry at 30 fps", patch: { fps: 30 } };
  }
  const lower = SIZE_STEPS.find((s) => s < cur.shortSide);
  if (lower) {
    return { label: `Retry at ${QUALITY_LABEL[lower]}`, patch: { shortSide: lower } };
  }
  if (cur.audioQuality === "original") {
    return { label: "Retry with standard sound quality", patch: { audioQuality: "standard" } };
  }
  return null;
}
