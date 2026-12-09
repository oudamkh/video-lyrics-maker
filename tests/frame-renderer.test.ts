import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { FrameRenderer, type RendererInput, type Surface } from "@/lib/export-engine/frame-renderer";
import { makeFrameGrid } from "@/lib/export-engine/timeline";
import { DEFAULT_BACKGROUND, DEFAULT_STYLE } from "@/store/style-store";

const W = 480, H = 270;
const make = (w: number, h: number): Surface => { const c: Canvas = createCanvas(w, h); return { canvas: c as unknown as Surface["canvas"], ctx: c.getContext("2d") as unknown as CanvasRenderingContext2D }; };
const input = (over: Partial<RendererInput> = {}): RendererInput => ({
  width: W, height: H,
  layers: [{ lines: [{ id: "a", text: "Hello bright world tonight", start: 0.5, end: 3.5 }, { id: "b", text: "Second line here", start: 4, end: 7 }], style: { ...DEFAULT_STYLE, shadow: 0 } }],
  background: { kind: "color", color: "#14131a", dim: 0.2 },
  still: null, video: null, watermark: null, logo: null, smoothingSamples: 4,
  ...over,
});
const grid = makeFrameGrid(8, 30);
const bytes = (s: Surface) => Buffer.from(s.ctx.getImageData(0, 0, W, H).data);

test("frame i is the same picture whatever was drawn before it, and however many times it's drawn", async () => {
  const a = new FrameRenderer(input(), grid, 8, make);
  const frames = [0, 15, 16, 17, 60, 61, 100, 130, 131, 200];
  const inOrder = new Map<number, Buffer>();
  for (const i of frames) { await a.render(i); inOrder.set(i, bytes(a.surface)); }

  const b = new FrameRenderer(input(), grid, 8, make); // a different instance, frames in a scrambled order
  for (const i of [...frames].reverse().sort((x, y) => ((x * 7) % 13) - ((y * 7) % 13))) {
    await b.render(i);
    assert.ok(bytes(b.surface).equals(inOrder.get(i)!), `frame ${i}`);
  }
  for (const i of frames) { await b.render(i); assert.ok(bytes(b.surface).equals(inOrder.get(i)!), `frame ${i} drawn again`); }
});

test("renderFresh matches render, so verification compares like with like", async () => {
  const r = new FrameRenderer(input(), grid, 8, make);
  for (const i of [20, 21, 90]) {
    await r.render(i);
    const drawn = bytes(r.surface);
    const fresh = await r.renderFresh(i, r.scratch());
    assert.ok(Buffer.from(fresh.ctx.getImageData(0, 0, W, H).data).equals(drawn), `frame ${i}`);
  }
});

test("an unchanged frame is reused rather than redrawn, and the pixels agree", async () => {
  const r = new FrameRenderer(input({ layers: [{ lines: [{ id: "a", text: "Still text", start: 0, end: 8 }], style: { ...DEFAULT_STYLE, highlight: "none", fade: 0, showNext: false } }] }), grid, 8, make);
  assert.equal(await r.render(10), true);
  const first = bytes(r.surface);
  assert.equal(await r.render(11), false, "nothing moved");
  assert.equal(await r.render(12), false);
  assert.ok(bytes(r.surface).equals(first));
  assert.equal(r.reused, 2);
  assert.equal(r.rendered, 1);
});

test("a moving highlight redraws every frame", async () => {
  const r = new FrameRenderer(input(), grid, 8, make);
  let drew = 0;
  for (let i = 20; i < 30; i++) if (await r.render(i)) drew++;
  assert.equal(drew, 10);
});

test("a video background is fetched by clip time, loops, and changes the picture", async () => {
  const asked: number[] = [];
  const clip = createCanvas(W, H);
  const video = {
    duration: 2,
    at: async (ts: number) => {
      asked.push(ts);
      const c = createCanvas(W, H); const x = c.getContext("2d"); x.fillStyle = ts < 1 ? "#ff0000" : "#0000ff"; x.fillRect(0, 0, W, H);
      return { canvas: c as unknown as CanvasImageSource, key: String(Math.floor(ts)) };
    },
  };
  void clip;
  const r = new FrameRenderer(input({ video, layers: [], smoothingSamples: 1, background: { kind: "video", color: "#000000", dim: 0 } }), grid, 8, make);
  await r.render(15);            // t = 0.5 → clip 0.5 → red
  const red = bytes(r.surface);
  await r.render(45);            // t = 1.5 → clip 1.5 → blue
  const blue = bytes(r.surface);
  await r.render(75);            // t = 2.5 → loops to clip 0.5 → red again
  assert.ok(!red.equals(blue));
  assert.ok(bytes(r.surface).equals(red), "after the loop point the clip starts over");
  assert.deepEqual(asked.map((x) => Math.round(x * 100) / 100), [0.5, 1.5, 0.5]);
});

test("the watermark and smoothing don't break determinism together", async () => {
  const cfg = { enabled: true, text: "Licensed", position: "bottom-right" as const, opacity: 0.8, sizePct: 3, when: "outro" as const, seconds: 2, showInPreview: true };
  const make1 = () => new FrameRenderer(input({ watermark: cfg, smoothingSamples: 8 }), grid, 8, make);
  const a = make1(), b = make1();
  for (const i of [5, 100, 225, 239]) { await a.render(i); await b.render(i); assert.ok(bytes(a.surface).equals(bytes(b.surface)), `frame ${i}`); }
  await a.render(100); const early = bytes(a.surface);
  await a.render(239); const late = bytes(a.surface);
  assert.ok(!early.equals(late), "the outro watermark appears only at the end");
});
