import { describe, expect, it } from "vitest";
import { defaultSettings, detectDevice, estimateMemoryBytes, exportLimits, memoryRisk } from "./device";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
const PIXEL = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36";

describe("detectDevice", () => {
  it("spots iPhones, Android phones, and iPads that pose as Macs", () => {
    expect(detectDevice({ userAgent: IPHONE })).toMatchObject({ mobile: true, ios: true });
    expect(detectDevice({ userAgent: PIXEL, deviceMemory: 8 })).toMatchObject({ mobile: true, ios: false, memoryGB: 8 });
    expect(detectDevice({ userAgent: MAC, maxTouchPoints: 5 })).toMatchObject({ mobile: true, ios: true });
  });
  it("treats a normal Mac or no navigator as desktop", () => {
    expect(detectDevice({ userAgent: MAC, maxTouchPoints: 0 }).mobile).toBe(false);
    expect(detectDevice(undefined)).toEqual({ mobile: false, ios: false, memoryGB: null });
  });
});

describe("exportLimits", () => {
  it("lets desktop go to 4K / 60 fps", () => {
    expect(exportLimits(detectDevice({ userAgent: MAC }))).toMatchObject({ maxShortSide: 2160, maxFps: 60 });
  });
  it("caps phones at 1080p / 30 fps, and low-memory phones at 720p", () => {
    expect(exportLimits(detectDevice({ userAgent: IPHONE }))).toMatchObject({ maxShortSide: 1080, maxFps: 30 });
    expect(exportLimits(detectDevice({ userAgent: PIXEL, deviceMemory: 2 }))).toMatchObject({ maxShortSide: 720 });
  });
  it("defaults to a lighter setting on phones", () => {
    expect(defaultSettings(exportLimits(detectDevice({ userAgent: IPHONE })))).toEqual({ shortSide: 720, fps: 30 });
    expect(defaultSettings(exportLimits(detectDevice({ userAgent: MAC })))).toEqual({ shortSide: 1080, fps: 30 });
  });
});

describe("memory estimate", () => {
  it("counts the decoded song (stereo float32), two copies of the file and the output", () => {
    expect(estimateMemoryBytes({ seconds: 100, sampleRate: 48000, fileBytes: 1000, outputBytes: 500 })).toBe(
      100 * 48000 * 8 + 2000 + 500,
    );
  });
  it("flags a very long song on a phone but not on a desktop", () => {
    // 15 min stereo float32 ≈ 345 MB decoded, plus the file copies and ~150 MB of recording
    const est = estimateMemoryBytes({ seconds: 900, sampleRate: 48000, fileBytes: 20e6, outputBytes: 150e6 });
    expect(memoryRisk(est, exportLimits(detectDevice({ userAgent: IPHONE })))).toBe("high");
    expect(memoryRisk(est, exportLimits(detectDevice({ userAgent: MAC })))).toBe("ok");
  });
  it("doesn't warn about an ordinary 3-minute song on a phone", () => {
    const est = estimateMemoryBytes({ seconds: 180, sampleRate: 48000, fileBytes: 8e6, outputBytes: 40e6 });
    expect(memoryRisk(est, exportLimits(detectDevice({ userAgent: IPHONE })))).toBe("ok");
  });
});
