import { describe, expect, it } from "vitest";
import { estimateBytes, exportSize, STATIC_BITRATE_FACTOR, videoBitrate } from "./formats";

describe("videoBitrate", () => {
  it("is much lower for still backgrounds than for moving footage", () => {
    const motion = videoBitrate(1920, 1080, 30, "motion");
    const still = videoBitrate(1920, 1080, 30, "static");
    expect(still).toBeLessThan(motion);
    expect(still / motion).toBeCloseTo(STATIC_BITRATE_FACTOR, 1);
  });
  it("never drops below the floor or above the cap", () => {
    expect(videoBitrate(320, 180, 24, "static")).toBe(1_500_000);
    expect(videoBitrate(3840, 2160, 60, "motion")).toBeLessThanOrEqual(50_000_000);
  });
  it("defaults to the motion rate so existing callers are unchanged", () => {
    expect(videoBitrate(1920, 1080, 30)).toBe(videoBitrate(1920, 1080, 30, "motion"));
  });
});

describe("estimateBytes", () => {
  it("shrinks for static content", () => {
    expect(estimateBytes(1920, 1080, 30, "high", 240, "static")).toBeLessThan(
      estimateBytes(1920, 1080, 30, "high", 240, "motion"),
    );
  });
});

describe("exportSize", () => {
  it("gives even dimensions per shape", () => {
    expect(exportSize("16:9", 1080)).toEqual({ width: 1920, height: 1080 });
    expect(exportSize("9:16", 720)).toEqual({ width: 720, height: 1280 });
    expect(exportSize("1:1", 1080)).toEqual({ width: 1080, height: 1080 });
  });
});
