import { test } from "node:test";
import assert from "node:assert/strict";
import { clampCenter, dragPosition, snapTo } from "@/lib/position";

test("a box can't be dragged out of the frame", () => {
  assert.equal(clampCenter(0, 0.4), 0.2);
  assert.equal(clampCenter(1, 0.4), 0.8);
  assert.equal(clampCenter(0.5, 0.4), 0.5);
  assert.equal(clampCenter(0.1, 1.5), 0.5, "a box wider than the frame stays centred");
});

test("values near the centre line snap to it; others are left alone", () => {
  assert.deepEqual(snapTo(0.505), { value: 0.5, guide: 0.5 });
  assert.deepEqual(snapTo(0.6), { value: 0.6, guide: null });
});

test("dragging moves by the pointer's travel as a share of the preview size", () => {
  const start = { pointerX: 100, pointerY: 100, posX: 0.5, posY: 0.5 };
  const view = { width: 800, height: 400 };
  const box = { w: 0.5, h: 0.1 };
  const r = dragPosition(start, { x: 260, y: 60 }, view, box, true);
  assert.ok(Math.abs(r.posX - 0.7) < 1e-9, String(r.posX)); // 160px of 800
  assert.ok(Math.abs(r.posY - 0.4) < 1e-9, String(r.posY)); // -40px of 400
});

test("dragging far past the edge stops at the edge", () => {
  const r = dragPosition({ pointerX: 0, pointerY: 0, posX: 0.5, posY: 0.5 }, { x: 5000, y: -5000 }, { width: 800, height: 400 }, { w: 0.5, h: 0.1 });
  assert.equal(r.posX, 0.75);
  assert.equal(r.posY, 0.05);
});

test("holding the free key skips snapping", () => {
  const start = { pointerX: 0, pointerY: 0, posX: 0.4, posY: 0.4 };
  const snapped = dragPosition(start, { x: 78, y: 0 }, { width: 800, height: 400 }, { w: 0.5, h: 0.1 });
  const free = dragPosition(start, { x: 78, y: 0 }, { width: 800, height: 400 }, { w: 0.5, h: 0.1 }, true);
  assert.equal(snapped.posX, 0.5);
  assert.equal(snapped.guideX, 0.5);
  assert.ok(Math.abs(free.posX - 0.4975) < 1e-9);
  assert.equal(free.guideX, null);
});
