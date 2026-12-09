import { test } from "node:test";
import assert from "node:assert/strict";
import { BUCKET_PX, OVERSCAN_PX, tickTimes, visibleLines, visibleWindow } from "@/lib/virtual";

const many = Array.from({ length: 5000 }, (_, i) => ({ id: `l${i}`, start: i * 2, end: i * 2 + 1.5 }));

test("only lines near the viewport are rendered, out of thousands", () => {
  const pps = 100;
  const { from, to } = visibleWindow(50_000, 1200, 1_000_000);
  const vis = visibleLines(many, pps, from, to);
  assert.ok(vis.length > 0 && vis.length < 20, `rendered ${vis.length} of ${many.length}`);
  // everything that is actually on screen is included
  for (const l of many) {
    const onScreen = l.end * pps >= 50_000 && l.start * pps <= 51_200;
    if (onScreen) assert.ok(vis.includes(l), l.id);
  }
});

test("the window has overscan on both sides and snaps to buckets", () => {
  const { from, to } = visibleWindow(10_000, 1000, 1e9);
  assert.ok(from <= 10_000 - OVERSCAN_PX && to >= 11_000 + OVERSCAN_PX);
  assert.equal(from % BUCKET_PX, 0);
  assert.equal(to % BUCKET_PX, 0);
  assert.deepEqual(visibleWindow(10_010, 1000, 1e9), visibleWindow(10_000, 1000, 1e9), "tiny scrolls don't change the window");
});

test("the window is clamped to the track", () => {
  const w = visibleWindow(0, 1200, 900);
  assert.equal(w.from, 0);
  assert.equal(w.to, 900);
});

test("the selected line stays mounted even when scrolled far away", () => {
  const vis = visibleLines(many, 100, 0, 2000, "l4000");
  assert.ok(vis.some((l) => l.id === "l4000"));
});

test("untimed lines are never rendered on the timeline", () => {
  const vis = visibleLines([{ id: "a", start: null, end: null }, { id: "b", start: 1, end: 2 }], 100, 0, 1000);
  assert.deepEqual(vis.map((l) => l.id), ["b"]);
});

test("ruler ticks are limited to the window, so zooming in on a long song stays cheap", () => {
  const ticks = tickTimes(1, 600, 640);
  assert.equal(ticks[0], 600);
  assert.equal(ticks.length, 41);
  assert.ok(tickTimes(1, 0, 3600).length === 3601); // full-song worst case is still bounded by duration/step
});
