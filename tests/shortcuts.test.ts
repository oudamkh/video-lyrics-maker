import { test } from "node:test";
import assert from "node:assert/strict";
import { matchShortcut, SHORTCUTS, type KeyLike } from "@/lib/shortcuts";

const k = (key: string, o: Partial<KeyLike> = {}): KeyLike => ({ key, code: o.code ?? key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
const ctx = (mode: "edit" | "sync" = "edit", typing = false) => ({ mode, typing });

test("space plays/pauses, except in sync mode (where it stamps) or while typing", () => {
  assert.equal(matchShortcut(k(" ", { code: "Space" }), ctx()), "playPause");
  assert.equal(matchShortcut(k(" ", { code: "Space" }), ctx("sync")), null);
  assert.equal(matchShortcut(k(" ", { code: "Space" }), ctx("edit", true)), null);
});

test("undo / redo work with Ctrl or Cmd, and are left to the text field while typing", () => {
  assert.equal(matchShortcut(k("z", { ctrlKey: true }), ctx()), "undo");
  assert.equal(matchShortcut(k("z", { metaKey: true }), ctx()), "undo");
  assert.equal(matchShortcut(k("Z", { ctrlKey: true, shiftKey: true }), ctx()), "redo");
  assert.equal(matchShortcut(k("y", { ctrlKey: true }), ctx()), "redo");
  assert.equal(matchShortcut(k("z", { ctrlKey: true }), ctx("edit", true)), null);
});

test("save and export still work inside text fields", () => {
  assert.equal(matchShortcut(k("s", { ctrlKey: true }), ctx("edit", true)), "save");
  assert.equal(matchShortcut(k("e", { metaKey: true }), ctx("edit", true)), "export");
});

test("arrow keys seek; shift makes it bigger; typing blocks them", () => {
  assert.equal(matchShortcut(k("ArrowLeft"), ctx()), "seekBack");
  assert.equal(matchShortcut(k("ArrowRight", { shiftKey: true }), ctx()), "seekForwardBig");
  assert.equal(matchShortcut(k("ArrowLeft"), ctx("edit", true)), null);
});

test("Delete removes a line outside sync mode only", () => {
  assert.equal(matchShortcut(k("Delete"), ctx()), "deleteLine");
  assert.equal(matchShortcut(k("Delete"), ctx("sync")), null);
});

test("Alt+digits switch panels", () => {
  assert.equal(matchShortcut(k("1", { code: "Digit1", altKey: true }), ctx()), "tabLyrics");
  assert.equal(matchShortcut(k("6", { code: "Digit6", altKey: true }), ctx()), "tabTracks");
});

test("a bare letter that isn't bound does nothing, and Ctrl+F isn't hijacked", () => {
  assert.equal(matchShortcut(k("q"), ctx()), null);
  assert.equal(matchShortcut(k("f", { ctrlKey: true }), ctx()), null);
  assert.equal(matchShortcut(k("f"), ctx()), "fitTimeline");
});

test("no two shortcuts claim the same key press", () => {
  const presses: KeyLike[] = [];
  for (const key of ["a","b","c","d","e","f","s","y","z","m"," ","+","=","-","?","[","]","Delete","Home","End","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","F1","1","2","3","4","5","6"]) {
    for (const ctrlKey of [false, true]) for (const shiftKey of [false, true]) for (const altKey of [false, true])
      presses.push(k(key, { code: /^\d$/.test(key) ? `Digit${key}` : key === " " ? "Space" : /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key, ctrlKey, shiftKey, altKey }));
  }
  for (const p of presses) {
    const hits = SHORTCUTS.filter((s) => s.match(p) && (!s.when || s.when({ mode: "edit", typing: false })));
    assert.ok(hits.length <= 1, `${JSON.stringify(p)} matches ${hits.map((h) => h.id).join(", ")}`);
  }
});
