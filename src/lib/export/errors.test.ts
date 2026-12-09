import { describe, expect, it } from "vitest";
import { ExportCancelled, ExportError, suggestRecovery, toExportError } from "./errors";

describe("toExportError", () => {
  it("passes ExportErrors through untouched", () => {
    const e = new ExportCancelled();
    expect(toExportError(e)).toBe(e);
  });
  it("classifies out-of-memory failures", () => {
    expect(toExportError(new RangeError("Array buffer allocation failed")).code).toBe("memory");
    const quota = new Error("full");
    quota.name = "QuotaExceededError";
    expect(toExportError(quota).code).toBe("memory");
  });
  it("classifies encoder failures", () => {
    const e = new Error("x");
    e.name = "EncodingError";
    expect(toExportError(e).code).toBe("recorder");
    expect(toExportError(new Error("The MediaRecorder failed")).code).toBe("recorder");
  });
  it("keeps anything else as unknown, with its message and cause", () => {
    const cause = new Error("boom");
    const e = toExportError(cause);
    expect(e).toBeInstanceOf(ExportError);
    expect(e.code).toBe("unknown");
    expect(e.message).toBe("boom");
    expect(e.cause).toBe(cause);
  });
});

describe("suggestRecovery", () => {
  const cur = { shortSide: 1080, fps: 60, audioQuality: "original" as const };
  it("lowers frame rate before size", () => {
    expect(suggestRecovery("memory", cur)?.patch).toEqual({ fps: 30 });
  });
  it("then steps size down one notch at a time", () => {
    expect(suggestRecovery("recorder", { ...cur, fps: 30 })?.patch).toEqual({ shortSide: 720 });
    expect(suggestRecovery("recorder", { ...cur, fps: 30, shortSide: 2160 })?.patch).toEqual({ shortSide: 1440 });
  });
  it("finally drops the audio quality, then gives up", () => {
    const floor = { shortSide: 720, fps: 30, audioQuality: "original" as const };
    expect(suggestRecovery("memory", floor)?.patch).toEqual({ audioQuality: "standard" });
    expect(suggestRecovery("memory", { ...floor, audioQuality: "standard" })).toBeNull();
  });
  it("offers a plain retry for blocked audio and nothing for causes lowering can't fix", () => {
    expect(suggestRecovery("audio-blocked", cur)?.patch).toEqual({});
    expect(suggestRecovery("decode", cur)).toBeNull();
    expect(suggestRecovery("cancelled", cur)).toBeNull();
  });
});
