import { test } from "node:test";
import assert from "node:assert/strict";
import { migrateProject, parseProject } from "@/lib/project/migrate";
import { PROJECT_VERSION } from "@/lib/project/schema";

const v1 = {
  version: 1,
  savedAt: 1700000000000,
  title: "Old song",
  audio: { fileName: "a.mp3", mime: "audio/mpeg" },
  lrcMeta: { ti: "Old song" },
  lines: [{ id: "l1", text: "Hello", start: 1, end: 3 }, { id: "l2", text: "World", start: null, end: null }],
  style: { color: "#abcdef", sizePct: 9 },
  background: { kind: "color", color: "#14131a", dim: 0.35, fileName: null, mime: null },
  aspect: "16:9",
  timeline: { pps: 80 },
};

test("a v1 project upgrades to one track holding its old lines and style", () => {
  const r = parseProject(v1);
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return;
  assert.equal(r.data.version, PROJECT_VERSION);
  assert.equal(r.data.tracks.length, 1);
  assert.equal(r.data.tracks[0].name, "Lyrics");
  assert.equal(r.data.tracks[0].lines.length, 2);
  assert.equal(r.data.tracks[0].style.color, "#abcdef");
  assert.deepEqual(r.data.tracks[0].lrcMeta, { ti: "Old song" });
  assert.equal(r.data.activeTrackId, r.data.tracks[0].id);
});

test("the migration doesn't mutate its input", () => {
  const copy = JSON.parse(JSON.stringify(v1));
  migrateProject(v1);
  assert.deepEqual(v1, copy);
});

test("a project from a newer app is refused with a clear message", () => {
  const r = parseProject({ ...v1, version: PROJECT_VERSION + 1 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /newer version/);
});

test("garbage and unknown versions are rejected, not half-loaded", () => {
  for (const bad of [null, 42, "x", {}, { version: "1" }, { version: 0 }, { version: 2, tracks: [] }]) {
    assert.equal(parseProject(bad).ok, false, JSON.stringify(bad));
  }
});

test("repairs duplicate track ids and a missing active track", () => {
  const t = (id: string) => ({ id, name: id, visible: true, lines: [], lrcMeta: {}, style: {} });
  const r = parseProject({ ...v1, version: 2, lines: undefined, style: undefined, lrcMeta: undefined, tracks: [t("a"), t("a")], activeTrackId: "zzz" });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(new Set(r.data.tracks.map((x) => x.id)).size, 2);
  assert.equal(r.data.activeTrackId, r.data.tracks[0].id);
});

test("out-of-range style values are rejected", () => {
  const r = parseProject({ ...v1, style: { sizePct: 9999 } });
  assert.equal(r.ok, false);
});

test("watermark settings survive, are optional for older files, and are range-checked", () => {
  const base = { ...v1, version: 2, lines: undefined, style: undefined, lrcMeta: undefined, tracks: [{ id: "main", name: "Lyrics", visible: true, lines: [], lrcMeta: {}, style: {} }], activeTrackId: "main" };
  const wm = { enabled: true, text: "© 2026 Me", position: "bottom-right", opacity: 0.7, sizePct: 2.4, when: "outro", seconds: 8, showInPreview: true };
  const ok = parseProject({ ...base, watermark: wm });
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.data.watermark?.when, "outro");
  assert.ok(parseProject(base).ok, "no watermark field: fine");
  assert.equal(parseProject({ ...base, watermark: { ...wm, opacity: 5 } }).ok, false);
  assert.equal(parseProject({ ...base, watermark: { ...wm, position: "nowhere" } }).ok, false);
});
