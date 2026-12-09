import { test } from "node:test";
import assert from "node:assert/strict";
import { Ring, readMetrics, recordPreviewFrame, resetMetrics, resetFrameClock } from "@/lib/metrics";

test("Ring keeps only the most recent samples", () => {
  const r = new Ring(5);
  for (let i = 1; i <= 10; i++) r.push(i);
  assert.equal(r.count, 5);
  assert.equal(r.avg(), 8); // 6..10
  assert.equal(r.max(), 10);
});

test("percentiles", () => {
  const r = new Ring(100);
  for (let i = 1; i <= 100; i++) r.push(i);
  assert.equal(r.percentile(50), 50);
  assert.equal(r.percentile(95), 95);
  assert.equal(r.percentile(100), 100);
  assert.equal(new Ring().percentile(95), 0, "empty ring is zero, not NaN");
});

test("preview metrics: draw time and frame rate come from recorded frames", () => {
  resetMetrics();
  for (let i = 0; i < 60; i++) recordPreviewFrame(2 + (i % 3), 1000 + i * (1000 / 60));
  const m = readMetrics();
  assert.ok(Math.abs(m.drawAvgMs - 3) < 0.1);
  assert.ok(Math.abs(m.fps - 60) < 1, `fps ${m.fps}`);
  assert.ok(m.drawP95Ms >= 4);
});

test("a pause between frames isn't counted as a slow frame once the clock is reset", () => {
  resetMetrics();
  recordPreviewFrame(1, 0);
  recordPreviewFrame(1, 16);
  resetFrameClock();
  recordPreviewFrame(1, 60_000);
  recordPreviewFrame(1, 60_016);
  assert.ok(readMetrics().fps > 50);
});
