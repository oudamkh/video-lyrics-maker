import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resetAll } from "./helpers";
import { commitHistory, HISTORY_LIMIT, installHistory, redo, resetHistory, undo, useHistoryStore } from "@/lib/history";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";

installHistory({ debounceMs: 20 });
const P = () => useProjectStore.getState();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  resetAll();
  resetHistory();
});

test("typing is merged into one step, and undo/redo walk through the steps", async () => {
  P().importLyrics("[00:01.00]Hello");
  commitHistory();
  const before = useHistoryStore.getState().past.length;
  const id = P().lines[0].id;
  for (const t of ["Hello w", "Hello wo", "Hello wor", "Hello world"]) P().updateText(id, t);
  await sleep(40);
  assert.equal(useHistoryStore.getState().past.length, before + 1, "four keystrokes → one entry");

  assert.ok(undo());
  assert.equal(P().lines[0].text, "Hello");
  assert.ok(redo());
  assert.equal(P().lines[0].text, "Hello world");
});

test("a new edit after undo discards the redo branch", async () => {
  P().importLyrics("[00:01.00]A");
  commitHistory();
  P().updateText(P().lines[0].id, "B");
  commitHistory();
  undo();
  assert.equal(useHistoryStore.getState().future.length, 1);
  P().updateText(P().lines[0].id, "C");
  commitHistory();
  assert.equal(useHistoryStore.getState().future.length, 0);
  assert.equal(redo(), false);
});

test("undo restores style, background colour, aspect and tracks together", () => {
  P().importLyrics("[00:01.00]A");
  commitHistory();
  useStyleStore.getState().setStyle({ color: "#00ff00" });
  useStyleStore.getState().setBackground({ color: "#123456", dim: 0.7 });
  useStyleStore.getState().setAspect("9:16");
  P().addTrack("Translation");
  commitHistory();

  undo();
  assert.equal(P().tracks.length, 1);
  assert.equal(useStyleStore.getState().style.color, "#ffffff");
  assert.equal(useStyleStore.getState().background.color, "#14131a");
  assert.equal(useStyleStore.getState().aspect, "16:9");
  redo();
  assert.equal(P().tracks.length, 2);
  assert.equal(useStyleStore.getState().aspect, "9:16");
});

test("switching the active track is navigation, not an undo step", () => {
  P().importLyrics("[00:01.00]A");
  const main = P().activeTrackId;
  P().addTrack("B");
  commitHistory();
  const before = useHistoryStore.getState().past.length;
  P().setActiveTrack(main);
  commitHistory();
  assert.equal(useHistoryStore.getState().past.length, before);
});

test("undo applies without recording itself as a new edit", async () => {
  P().importLyrics("[00:01.00]A");
  commitHistory();
  P().updateText(P().lines[0].id, "B");
  commitHistory();
  undo();
  await sleep(40);
  const { past, future } = useHistoryStore.getState();
  assert.equal(future.length, 1);
  assert.equal(past.length, 1);
});

test("history is capped, and old snapshots share structure rather than copying it", () => {
  P().importLyrics(Array.from({ length: 500 }, (_, i) => `[00:${String(i % 60).padStart(2, "0")}.00]Line ${i}`).join("\n"));
  commitHistory();
  for (let i = 0; i < HISTORY_LIMIT + 30; i++) {
    P().updateText(P().lines[0].id, `v${i}`);
    commitHistory();
  }
  const { past } = useHistoryStore.getState();
  assert.equal(past.length, HISTORY_LIMIT);
  // the 499 lines that never changed are the very same objects in the oldest and newest snapshots
  assert.equal(past[0].tracks[0].lines[400], past[past.length - 1].tracks[0].lines[400]);
});

test("undo on an empty history does nothing", () => {
  assert.equal(undo(), false);
  assert.equal(redo(), false);
});

test("undo and redo leave you on the panel you're working in", () => {
  P().importLyrics("[00:01.00]A");
  commitHistory();
  P().setMode("style");
  useStyleStore.getState().setStyle({ sizePct: 12 });
  commitHistory();
  undo();
  assert.equal(P().mode, "style", "stays on the Style panel");
  redo();
  assert.equal(P().mode, "style");
});
