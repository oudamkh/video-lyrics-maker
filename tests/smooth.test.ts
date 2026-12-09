import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { frameSignature, renderFrame, renderFrameSupersampled, subFrameTimes, type Layer, type SuperSampling } from "@/lib/render/frame";
import { sweepProgress } from "@/lib/render/text";
import { DEFAULT_BACKGROUND, DEFAULT_STYLE } from "@/store/style-store";

const W = 640, H = 360;
const bg = { ...DEFAULT_BACKGROUND, dim: 0 };
const layer = (over = {}): Layer => ({
  lines: [{ id: "a", text: "Hello bright world tonight we sing", start: 0.5, end: 4.5 }],
  style: { ...DEFAULT_STYLE, showNext: false, shadow: 0, fade: 0, highlight: "word", ...over },
});
const surf = () => { const c: Canvas = createCanvas(W, H); return { canvas: c as unknown as CanvasImageSource, ctx: c.getContext("2d") as unknown as CanvasRenderingContext2D, raw: c }; };
const draw = (t: number, L = layer(), ss?: Partial<SuperSampling>) => {
  const out = surf();
  const f = { t, layers: [L], background: bg, source: null };
  if (ss) renderFrameSupersampled(out.ctx, W, H, f, { samples: 4, shutter: 0.5, frameDuration: 1 / 30, accum: surf(), sub: surf(), ...ss } as SuperSampling);
  else renderFrame(out.ctx, W, H, f);
  return out.raw;
};
const pixels = (c: Canvas) => Buffer.from(c.getContext("2d").getImageData(0, 0, W, H).data);

const isHi = (r: number, g: number, b: number) => r > 120 && r > b + 60 && b < r * 0.6;
const isBase = (r: number, g: number, b: number) => r > 200 && g > 200 && b > 200;

/** Word boundaries on the line: runs of columns holding base-colour ink, split where the gap is wider than a letter gap. */
function wordRanges(c: Canvas): [number, number][] {
  const d = c.getContext("2d").getImageData(0, 0, W, H).data;
  const ink: boolean[] = [];
  for (let x = 0; x < W; x++) { let on = false; for (let y = 0; y < H && !on; y++) { const i = (y * W + x) * 4; on = isBase(d[i], d[i + 1], d[i + 2]) || isHi(d[i], d[i + 1], d[i + 2]); } ink.push(on); }
  const words: [number, number][] = []; let start = -1, gap = 0;
  for (let x = 0; x < W; x++) {
    if (ink[x]) { if (start < 0) start = x; gap = 0; } else if (start >= 0 && ++gap > 4) { words.push([start, x - gap]); start = -1; gap = 0; }
  }
  if (start >= 0) words.push([start, W - 1]);
  return words;
}

/** The first moment any highlighted ink appears inside [x0, x1], sampling at `rate` frames per second. */
function revealTime(x0: number, x1: number, t0: number, t1: number, rate: number, L = layer()): number {
  for (let t = t0; t <= t1; t += 1 / rate) {
    const d = draw(t, L).getContext("2d").getImageData(x0, 0, x1 - x0 + 1, H).data;
    for (let i = 0; i < d.length; i += 4) if (isHi(d[i], d[i + 1], d[i + 2])) return t;
  }
  return NaN;
}

test("each word lights up exactly when the sweep reaches it: reveal time is linear in position along the line", () => {
  const words = wordRanges(draw(0.51));
  assert.ok(words.length >= 6, `found ${words.length} words`);
  const rate = 120;
  const pts = words.map(([x0, x1]) => ({ x: x0, t: revealTime(x0, x1, 0.5, 4.2, rate) }));
  // least-squares line through (x, t)
  const n = pts.length, mx = pts.reduce((a, p) => a + p.x, 0) / n, mt = pts.reduce((a, p) => a + p.t, 0) / n;
  const slope = pts.reduce((a, p) => a + (p.x - mx) * (p.t - mt), 0) / pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const resid = pts.map((p) => p.t - (mt + slope * (p.x - mx)));
  const worst = Math.max(...resid.map(Math.abs));
  console.log(`      reveal-time residuals (ms): ${resid.map((r) => Math.round(r * 1000)).join(" ")}  worst ${Math.round(worst * 1000)} ms = ${(worst * 30).toFixed(2)} frames @30fps`);
  assert.ok(worst < 0.04, `worst deviation ${Math.round(worst * 1000)} ms`);
  // the line's speed matches the model: 0.9 of the line's duration across the full text width
  const total = words[words.length - 1][1] - words[0][0];
  const expectedPxPerSec = total / (4 * 0.9);
  assert.ok(Math.abs(1 / slope - expectedPxPerSec) / expectedPxPerSec < 0.1, `speed ${(1 / slope).toFixed(0)} vs ${expectedPxPerSec.toFixed(0)} px/s`);
});

test("sweepProgress is linear, starts at the line start, and finishes before the line ends", () => {
  assert.equal(sweepProgress(0.5, 0.5, 4.5), 0);
  assert.ok(Math.abs(sweepProgress(2.3, 0.5, 4.5) - 0.5) < 1e-9);
  assert.ok(Math.abs(sweepProgress(4.1, 0.5, 4.5) - 1) < 1e-9);
  assert.equal(sweepProgress(4.4, 0.5, 4.5), 1);
});

test("highlight 'line' mode still lights the whole line at once", () => {
  const hiCount = (c: Canvas) => { const d = c.getContext("2d").getImageData(0, 0, W, H).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (isHi(d[i], d[i + 1], d[i + 2])) n++; return n; };
  const early = hiCount(draw(0.6, layer({ highlight: "line" })));
  const late = hiCount(draw(4.4, layer({ highlight: "word" })));
  assert.ok(Math.abs(early - late) / late < 0.02, `${early} vs ${late}`);
});

test("sub-frame times are centred on the frame and cover the shutter window", () => {
  const t = subFrameTimes(1, 1 / 30, 0.5, 4);
  assert.equal(t.length, 4);
  assert.ok(Math.abs((t[0] + t[3]) / 2 - 1) < 1e-12, "symmetric about the frame time");
  assert.ok(Math.abs(t[3] - t[0] - (3 / 4) * 0.5 / 30) < 1e-12);
  assert.deepEqual(subFrameTimes(2, 1 / 24, 0.5, 4), subFrameTimes(2, 1 / 24, 0.5, 4), "no randomness");
});

test("a frame where nothing moves is identical with or without supersampling", () => {
  const still = layer({ highlight: "none" });
  assert.ok(pixels(draw(2, still)).equals(pixels(draw(2, still, { samples: 8 }))));
  assert.ok(pixels(draw(0.1)).equals(pixels(draw(0.1, layer(), { samples: 4 }))), "before the line: nothing moves");
});

test("supersampling softens the moving edge but keeps the overall picture", () => {
  const plain = pixels(draw(2));
  const blurred = pixels(draw(2, layer(), { samples: 8, shutter: 1 }));
  assert.ok(!plain.equals(blurred), "the edge region differs");
  let diff = 0, n = 0, same = 0;
  for (let i = 0; i < plain.length; i += 4) { const d = Math.abs(plain[i] - blurred[i]) + Math.abs(plain[i + 1] - blurred[i + 1]) + Math.abs(plain[i + 2] - blurred[i + 2]); if (d > 0) { diff += d; n++; } else same++; }
  assert.ok(same > plain.length / 4 * 0.9, "almost all pixels are untouched");
  assert.ok(n < 4000, `only the pixels around the moving edge change (${n})`);
});

test("supersampled output is deterministic and independent of the order frames are drawn in", () => {
  const ss = { samples: 4 };
  const forward = [1.0, 1.0333, 1.0667, 1.1].map((t) => pixels(draw(t, layer(), ss)));
  const reverse = [1.1, 1.0667, 1.0333, 1.0].map((t) => pixels(draw(t, layer(), ss))).reverse();
  forward.forEach((f, i) => assert.ok(f.equals(reverse[i]), `frame ${i}`));
});

test("supersampled frames dedupe like plain ones: signatures still match when nothing moves", () => {
  const L = [layer({ highlight: "none" })];
  assert.equal(frameSignature({ t: 2, layers: L }), frameSignature({ t: 2.03, layers: L }));
});
