import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resetAll } from "./helpers";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import { layersFromTracks } from "@/lib/tracks";

beforeEach(resetAll);

const P = () => useProjectStore.getState();

test("editing lines writes through to the active track", () => {
  P().importLyrics("[00:01.00]One\n[00:03.00]Two");
  assert.equal(P().tracks[0].lines.length, 2);
  P().updateText(P().lines[0].id, "Uno");
  assert.equal(P().tracks[0].lines[0].text, "Uno");
  assert.equal(P().lines, P().tracks[0].lines, "mirror and track share the same array");
});

test("a new track starts empty, smaller and lower, and becomes active", () => {
  P().importLyrics("[00:01.00]Hello");
  const mainStyle = useStyleStore.getState().style;
  const id = P().addTrack("Translation");
  assert.equal(P().activeTrackId, id);
  assert.equal(P().lines.length, 0);
  const t = P().tracks.find((x) => x.id === id)!;
  assert.ok(t.style.sizePct < mainStyle.sizePct);
  assert.ok(t.style.posY > mainStyle.posY);
  assert.equal(useStyleStore.getState().style, t.style, "style panel now shows the new track's style");
});

test("switching tracks swaps lines and style, and edits stay on their own track", () => {
  P().importLyrics("[00:01.00]Main line");
  const main = P().activeTrackId;
  const tr = P().addTrack("Translation");
  P().importLyrics("[00:01.00]Ligne principale");
  useStyleStore.getState().setStyle({ color: "#ff0000" });

  P().setActiveTrack(main);
  assert.equal(P().lines[0].text, "Main line");
  assert.notEqual(useStyleStore.getState().style.color, "#ff0000");

  P().setActiveTrack(tr);
  assert.equal(P().lines[0].text, "Ligne principale");
  assert.equal(useStyleStore.getState().style.color, "#ff0000");
  assert.equal(P().tracks.find((t) => t.id === main)!.lines[0].text, "Main line");
});

test("style edits land on the active track only", () => {
  const main = P().activeTrackId;
  P().addTrack("B");
  useStyleStore.getState().setStyle({ sizePct: 12 });
  assert.equal(P().tracks.find((t) => t.id === main)!.style.sizePct, 7);
  assert.equal(P().tracks.find((t) => t.id === P().activeTrackId)!.style.sizePct, 12);
});

test("removing tracks: keeps at least one, falls back to a neighbour", () => {
  const a = P().activeTrackId;
  const b = P().addTrack("B");
  P().removeTrack(b);
  assert.equal(P().activeTrackId, a);
  P().removeTrack(a);
  assert.equal(P().tracks.length, 1, "last track can't be removed");
});

test("hidden tracks are left out of the render layers; order sets draw order", () => {
  P().importLyrics("[00:01.00]A");
  const b = P().addTrack("B");
  P().importLyrics("[00:01.00]B");
  assert.equal(layersFromTracks(P().tracks).length, 2);
  P().setTrackVisible(b, false);
  assert.equal(layersFromTracks(P().tracks).length, 1);
  P().setTrackVisible(b, true);
  P().moveTrack(b, -1);
  assert.equal(P().tracks[0].id, b);
  assert.equal(layersFromTracks(P().tracks)[0].lines[0].text, "B");
});

test("track count is capped", () => {
  for (let i = 0; i < 20; i++) P().addTrack("X");
  assert.equal(P().tracks.length, 8);
});

test("timeline drag on a secondary track doesn't touch the main track", () => {
  P().importLyrics("[00:01.00]Main");
  const main = P().activeTrackId;
  P().addTrack("B");
  P().importLyrics("[00:01.00]B line");
  const id = P().lines[0].id;
  P().setLineTimes(id, 5, 7);
  assert.equal(P().lines[0].start, 5);
  assert.equal(P().tracks.find((t) => t.id === main)!.lines[0].start, 1);
});
