import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearLayoutCache, layoutCacheSize, layoutCached } from "./text";

function fakeCtx(font = "40px Test") {
  const measureText = vi.fn((s: string) => ({ width: s.length * 10 }));
  return { ctx: { font, measureText } as unknown as CanvasRenderingContext2D, measureText };
}

describe("layoutCached", () => {
  beforeEach(clearLayoutCache);

  it("measures a line once and reuses the layout on every later frame", () => {
    const { ctx, measureText } = fakeCtx();
    const a = layoutCached(ctx, "hello big world", 1000);
    const calls = measureText.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) expect(layoutCached(ctx, "hello big world", 1000)).toBe(a);
    expect(measureText.mock.calls.length).toBe(calls);
  });

  it("keys on font and width, since both change the result", () => {
    const small = fakeCtx("20px Test").ctx;
    const large = fakeCtx("40px Test").ctx;
    expect(layoutCached(small, "same text", 500)).not.toBe(layoutCached(large, "same text", 500));
    expect(layoutCached(small, "same text", 500)).not.toBe(layoutCached(small, "same text", 300));
  });

  it("wraps long text into more than one row", () => {
    const { ctx } = fakeCtx();
    expect(layoutCached(ctx, "aaaa bbbb cccc dddd eeee ffff", 120).length).toBeGreaterThan(1);
  });

  it("stays bounded", () => {
    const { ctx } = fakeCtx();
    for (let i = 0; i < 500; i++) layoutCached(ctx, `line ${i}`, 500);
    expect(layoutCacheSize()).toBeLessThanOrEqual(96);
  });
});
