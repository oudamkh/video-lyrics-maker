import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, loadImage, type Canvas } from "@napi-rs/canvas";
import { buildBackgroundCache, frameSignature, layerBox, layerState, renderFrame, watermarkAlpha, type Layer } from "@/lib/render/frame";
import { DEFAULT_BACKGROUND, DEFAULT_STYLE } from "@/store/style-store";
import type { WatermarkConfig } from "@/types/style";

const line = (id: string, text: string, start: number, end: number) => ({ id, text, start, end });
const layer = (over = {}): Layer => ({
  lines: [line("a", "Hello bright world", 1, 4), line("b", "Second line here", 5, 8)],
  style: { ...DEFAULT_STYLE, ...over },
});
const wm = (over: Partial<WatermarkConfig> = {}): WatermarkConfig => ({
  enabled: true, text: "Licensed to Test", position: "bottom-right", opacity: 0.8, sizePct: 2.5, when: "always", seconds: 5, showInPreview: true, ...over,
});
const ctxOf = (w: number, h: number) => { const c = createCanvas(w, h); return { c, ctx: c.getContext("2d") as unknown as CanvasRenderingContext2D }; };
const pixels = (c: Canvas) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
/** share of pixels that differ from the plain background */
function litShare(c: Canvas, region?: { x: number; y: number; w: number; h: number }) {
  const d = c.getContext("2d").getImageData(region?.x ?? 0, region?.y ?? 0, region?.w ?? c.width, region?.h ?? c.height).data;
  const bg = [0x14, 0x13, 0x1a];
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 40) n++;
  return n / (d.length / 4);
}
const bg = { ...DEFAULT_BACKGROUND, dim: 0 };

test("a lyric line draws text where the style says, and nothing outside its time", () => {
  const { c, ctx } = ctxOf(640, 360);
  renderFrame(ctx, 640, 360, { t: 2, layers: [layer()], background: bg, source: null });
  assert.ok(litShare(c, { x: 100, y: 150, w: 440, h: 60 }) > 0.02, "text is in the middle band");
  assert.ok(litShare(c, { x: 0, y: 0, w: 640, h: 80 }) < 0.001, "top stays empty");

  const idle = ctxOf(640, 360);
  renderFrame(idle.ctx, 640, 360, { t: 4.5, layers: [layer({ showNext: false })], background: bg, source: null });
  assert.equal(litShare(idle.c), 0, "between lines (no preview) nothing is drawn");
});

test("posX moves the text sideways and never lets it leave the frame", () => {
  const draw = (posX: number) => {
    const { c, ctx } = ctxOf(640, 360);
    renderFrame(ctx, 640, 360, { t: 2, layers: [layer({ posX, maxWidth: 0.5, align: "center", sizePct: 6 })], background: bg, source: null });
    // centre of mass of lit pixels
    const d = pixels(c); let sx = 0, n = 0, minX = 640, maxX = 0;
    for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) { const i = (y * 640 + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 300) { sx += x; n++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); } }
    return { cx: sx / n, minX, maxX };
  };
  const left = draw(0.25), mid = draw(0.5), right = draw(0.75), edge = draw(1);
  assert.ok(left.cx < mid.cx - 60 && right.cx > mid.cx + 60, `${left.cx} < ${mid.cx} < ${right.cx}`);
  assert.ok(edge.maxX <= 640 && edge.minX >= 0 && edge.maxX > 560, "posX=1 hugs the right edge without clipping");
});

test("layerBox matches where text is drawn, and stays in frame", () => {
  const b = layerBox({ ...DEFAULT_STYLE, posX: 0.5, posY: 0.5, maxWidth: 0.8 }, 1000, 500);
  assert.equal(Math.round(b.x), 100); assert.equal(Math.round(b.w), 800);
  assert.ok(Math.abs(b.y + b.h / 2 - 250) < 1e-6);
  const off = layerBox({ ...DEFAULT_STYLE, posX: 1.5 as number, maxWidth: 0.8 }, 1000, 500);
  assert.ok(off.x + off.w <= 1000);
});

test("the watermark is drawn in its corner, and not elsewhere", () => {
  const { c, ctx } = ctxOf(640, 360);
  renderFrame(ctx, 640, 360, { t: 0, layers: [], background: bg, source: null, watermark: { config: wm(), logo: null }, duration: 10 });
  assert.ok(litShare(c, { x: 400, y: 320, w: 240, h: 40 }) > 0.01, "bottom-right has the mark");
  assert.equal(litShare(c, { x: 0, y: 0, w: 320, h: 180 }), 0, "top-left is clean");

  const tl = ctxOf(640, 360);
  renderFrame(tl.ctx, 640, 360, { t: 0, layers: [], background: bg, source: null, watermark: { config: wm({ position: "top-left" }), logo: null }, duration: 10 });
  assert.ok(litShare(tl.c, { x: 0, y: 0, w: 240, h: 40 }) > 0.01);
});

test("a disabled or empty watermark draws nothing", () => {
  for (const cfg of [wm({ enabled: false }), wm({ text: "   " })]) {
    const { c, ctx } = ctxOf(320, 180);
    renderFrame(ctx, 320, 180, { t: 0, layers: [], background: bg, source: null, watermark: { config: cfg, logo: null }, duration: 10 });
    assert.equal(litShare(c), 0);
  }
});

test("watermark timing: intro window, outro window, fades on the open edge only", () => {
  const intro = wm({ when: "intro", seconds: 5 });
  assert.equal(watermarkAlpha(intro, 0, 60), 0.8, "an intro is fully visible from the first frame");
  assert.equal(watermarkAlpha(intro, 2, 60), 0.8);
  assert.ok(watermarkAlpha(intro, 4.9, 60) < 0.8 && watermarkAlpha(intro, 4.9, 60) > 0, "fades out at its end");
  assert.equal(watermarkAlpha(intro, 5.5, 60), 0);
  const outro = wm({ when: "outro", seconds: 5 });
  assert.equal(watermarkAlpha(outro, 30, 60), 0);
  assert.ok(watermarkAlpha(outro, 55.1, 60) < 0.8, "fades in at the start of the outro");
  assert.equal(watermarkAlpha(outro, 60, 60), 0.8, "an outro is fully visible on the last frame");
  assert.equal(watermarkAlpha(wm(), 12345, 60), 0.8);
});

test("a logo is drawn next to the text", async () => {
  const logo = createCanvas(40, 40); const lc = logo.getContext("2d"); lc.fillStyle = "#ff0000"; lc.fillRect(0, 0, 40, 40);
  const { c, ctx } = ctxOf(640, 360);
  renderFrame(ctx, 640, 360, { t: 0, layers: [], background: bg, source: null, watermark: { config: wm({ position: "bottom-left", opacity: 1 }), logo: { el: logo as unknown as CanvasImageSource, w: 40, h: 40 } }, duration: 10 });
  const d = c.getContext("2d").getImageData(0, 300, 120, 60).data;
  let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60) red++;
  assert.ok(red > 60, `logo pixels: ${red}`);
  const plain = ctxOf(640, 360);
  renderFrame(plain.ctx, 640, 360, { t: 0, layers: [], background: bg, source: null, watermark: { config: wm({ position: "bottom-left", opacity: 1 }), logo: null }, duration: 10 });
  const d2 = plain.c.getContext("2d").getImageData(0, 300, 120, 60).data;
  let red2 = 0; for (let i = 0; i < d2.length; i += 4) if (d2[i] > 200 && d2[i + 1] < 60) red2++;
  assert.equal(red2, 0, "no logo, no red");
  void loadImage;
});

test("frameSignature: identical while nothing changes, different the moment something does", () => {
  const L = [layer({ highlight: "line", showNext: false })];
  const sig = (t: number) => frameSignature({ t, layers: L, watermark: null, duration: 10 });
  assert.equal(sig(0.1), sig(0.9), "before the first line: same");
  assert.equal(sig(1.6), sig(3.0), "mid-line with line-highlighting: same (no fade, no progress)");
  assert.notEqual(sig(0.9), sig(1.05), "line starts: different (fade begins)");
  assert.notEqual(sig(3.0), sig(5.2), "next line: different");
  assert.equal(sig(4.2), sig(4.8), "the gap between lines: same");
  const W = [layer({ highlight: "word", showNext: false })];
  const wsig = (t: number) => frameSignature({ t, layers: W, watermark: null, duration: 10 });
  assert.notEqual(wsig(2.0), wsig(2.033), "word-by-word highlighting changes every frame");
  assert.equal(wsig(4.5), wsig(4.9), "…but not in the gaps");
});

test("deduped frames are pixel-identical to freshly drawn ones", () => {
  // the whole point of skipping: if signatures match, drawing again must give the same picture
  const L = [layer({ highlight: "line", fade: 0.15 })];
  const draw = (t: number) => { const { c, ctx } = ctxOf(320, 180); renderFrame(ctx, 320, 180, { t, layers: L, background: bg, source: null }); return Buffer.from(pixels(c)); };
  const sig = (t: number) => frameSignature({ t, layers: L, watermark: null });
  let checked = 0;
  for (let t = 0; t < 9; t += 0.37) {
    const t2 = t + 0.04;
    if (sig(t) === sig(t2)) { assert.ok(draw(t).equals(draw(t2)), `t=${t.toFixed(2)} vs ${t2.toFixed(2)}`); checked++; }
  }
  assert.ok(checked > 10, `compared ${checked} pairs`);
});

test("the cached background draws the same pixels as drawing it each time", () => {
  const photo = createCanvas(400, 300); const pc = photo.getContext("2d");
  const g = pc.createLinearGradient(0, 0, 400, 300); g.addColorStop(0, "#ff7a00"); g.addColorStop(1, "#1a2bff"); pc.fillStyle = g; pc.fillRect(0, 0, 400, 300);
  const source = { el: photo as unknown as CanvasImageSource, w: 400, h: 300 };
  const bgc = { ...DEFAULT_BACKGROUND, dim: 0.3 };
  const direct = ctxOf(320, 180), cached = ctxOf(320, 180);
  renderFrame(direct.ctx, 320, 180, { t: 2, layers: [layer()], background: bgc, source });
  const cache = buildBackgroundCache((w, h) => createCanvas(w, h) as unknown as OffscreenCanvas, 320, 180, bgc, source);
  renderFrame(cached.ctx, 320, 180, { t: 2, layers: [layer()], background: bgc, source, bgCache: cache as unknown as CanvasImageSource });
  assert.ok(Buffer.from(pixels(direct.c)).equals(Buffer.from(pixels(cached.c))));
});

test("layerState picks the latest line on overlap and previews the next one only when close", () => {
  const l = layer();
  assert.equal(layerState(l, 2).active?.text, "Hello bright world");
  assert.equal(layerState(l, 2).next?.text, "Second line here");
  assert.equal(layerState({ ...l, lines: [line("x", "Late", 20, 22)] }, 5).next, null, "20s away: no preview");
  assert.equal(layerState({ ...l, lines: [line("x", "Soon", 6, 8)] }, 5).next?.text, "Soon");
});
