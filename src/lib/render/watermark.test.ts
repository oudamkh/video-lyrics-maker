import { describe, expect, it } from "vitest";
import { DEFAULT_WATERMARK, resolveWatermark, watermarkAnchor } from "./watermark";

describe("resolveWatermark", () => {
  it("forces the standard mark when unlicensed, whatever was asked for", () => {
    expect(resolveWatermark(null, false)).toBe(DEFAULT_WATERMARK);
    expect(resolveWatermark({ ...DEFAULT_WATERMARK, text: "mine", opacity: 0 }, false)).toBe(DEFAULT_WATERMARK);
  });
  it("honours the request when licensed, including none at all", () => {
    expect(resolveWatermark(null, true)).toBeNull();
    const custom = { ...DEFAULT_WATERMARK, text: "mine" };
    expect(resolveWatermark(custom, true)).toBe(custom);
  });
});

describe("watermarkAnchor", () => {
  const W = 1000;
  const H = 500;
  it("places each corner inside the margin with matching alignment", () => {
    expect(watermarkAnchor(W, H, "bottom-right", 20)).toEqual({ x: 980, y: 480, align: "right", baseline: "bottom" });
    expect(watermarkAnchor(W, H, "bottom-left", 20)).toEqual({ x: 20, y: 480, align: "left", baseline: "bottom" });
    expect(watermarkAnchor(W, H, "top-right", 20)).toEqual({ x: 980, y: 20, align: "right", baseline: "top" });
    expect(watermarkAnchor(W, H, "top-left", 20)).toEqual({ x: 20, y: 20, align: "left", baseline: "top" });
    expect(watermarkAnchor(W, H, "bottom-center", 20)).toEqual({ x: 500, y: 480, align: "center", baseline: "bottom" });
  });
});
