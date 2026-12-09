import "fake-indexeddb/auto";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resetAll } from "./helpers";
import { detectCrash, HEARTBEAT_MS, STALE_MS, startHeartbeat, type KV } from "@/lib/crash";
import { idbGet, idbSet } from "@/lib/project/idb";
import { checkForSavedSession, persist, resumeSession, ROTATE_MS, _resetSessionForTests } from "@/lib/project/session";
import { useProjectStore } from "@/store/project-store";
import { useSessionStore } from "@/store/session-store";
import { useQueueStore, restoreQueue, _resetQueueForTests } from "@/lib/queue/queue";
import { saveIndex } from "@/lib/queue/persist";
import type { JobMeta } from "@/lib/queue/types";
import { logError, recentErrors, diagnosticsReport } from "@/lib/diagnostics";

class MemKV implements KV {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const P = () => useProjectStore.getState();

// ---- crash detection ----------------------------------------------------------------------------

test("a session that stopped beating without closing cleanly is reported as a crash", () => {
  const kv = new MemKV();
  const t0 = 1_000_000;
  const hb = startHeartbeat(kv, "tab-a", () => t0);
  void hb;
  const r = detectCrash(kv, t0 + STALE_MS + 1);
  assert.equal(r.crashed, true);
  assert.equal(r.lastSeen, t0);
  assert.equal(kv.length, 0, "the dead record is cleared so it's reported once");
  assert.equal(detectCrash(kv, t0 + STALE_MS * 5).crashed, false);
});

test("a normal close is not a crash", () => {
  const kv = new MemKV();
  let now = 5000;
  const hb = startHeartbeat(kv, "tab-a", () => now);
  now += HEARTBEAT_MS; hb.beat();
  now += HEARTBEAT_MS; hb.close();
  assert.equal(detectCrash(kv, now + STALE_MS * 3).crashed, false);
  assert.equal(kv.length, 0);
});

test("another tab that is still beating is left alone", () => {
  const kv = new MemKV();
  const now = 100_000;
  startHeartbeat(kv, "other-tab", () => now - 2000);
  const r = detectCrash(kv, now);
  assert.equal(r.crashed, false);
  assert.equal(kv.length, 1, "its record stays");
});

test("a corrupt heartbeat record counts as dead rather than throwing", () => {
  const kv = new MemKV();
  kv.setItem("lvs:session:x", "{not json");
  assert.equal(detectCrash(kv, STALE_MS + 10).crashed, true);
});

// ---- autosave rotation and fallback -------------------------------------------------------------

beforeEach(() => {
  resetAll();
  _resetSessionForTests();
  useSessionStore.setState({ phase: "checking", saved: null, error: null, busy: false });
});

test("autosave keeps the previous version, and only rotates once a minute", async () => {
  P().importLyrics("[00:01.00]First version");
  await persist();
  P().updateText(P().lines[0].id, "Second version");
  await persist(); // within ROTATE_MS of the first: prev must not be overwritten by this
  const prev1 = await idbGet<{ tracks: { lines: { text: string }[] }[] }>("project-prev");
  assert.equal(prev1, undefined, "the first save has nothing before it to keep");

  _resetSessionForTests(); // pretend a minute passed
  P().updateText(P().lines[0].id, "Third version");
  await persist();
  const prev = await idbGet<{ tracks: { lines: { text: string }[] }[] }>("project-prev");
  const cur = await idbGet<{ tracks: { lines: { text: string }[] }[] }>("project");
  assert.equal(prev?.tracks[0].lines[0].text, "Second version");
  assert.equal(cur?.tracks[0].lines[0].text, "Third version");
  assert.ok(ROTATE_MS >= 30_000);
});

test("if the newest autosave is damaged, the previous one is offered and says so", async () => {
  P().importLyrics("[00:01.00]Good version");
  await persist();
  _resetSessionForTests();
  P().updateText(P().lines[0].id, "Newer");
  await persist();
  await idbSet("project", { version: 2, garbage: true }); // simulate a bad write

  await checkForSavedSession();
  const s = useSessionStore.getState();
  assert.equal(s.phase, "prompt");
  assert.equal(s.saved?.usedBackup, true);

  P().reset();
  await resumeSession();
  assert.equal(P().lines[0]?.text, "Good version");
  assert.equal(useSessionStore.getState().phase, "ready");
});

test("with both autosaves unusable, the app starts clean instead of failing", async () => {
  await idbSet("project", "nonsense");
  await idbSet("project-prev", { version: 99 });
  await checkForSavedSession();
  assert.equal(useSessionStore.getState().phase, "ready");
  assert.equal(useSessionStore.getState().saved, null);
});

test("the resume prompt offers the earlier autosave when there is one", async () => {
  P().importLyrics("[00:01.00]v1");
  await persist();
  _resetSessionForTests();
  P().updateText(P().lines[0].id, "v2");
  await persist();
  await checkForSavedSession();
  assert.equal(useSessionStore.getState().saved?.hasPrevious, true);
  await resumeSession("previous");
  assert.equal(P().lines[0].text, "v1");
});

// ---- queue recovery -----------------------------------------------------------------------------

const job = (over: Partial<JobMeta>): JobMeta => ({
  id: crypto.randomUUID(), title: "Song", createdAt: 1, status: "queued", progress: 0, attempts: 0, width: 1280, height: 720,
  settings: { engine: "studio", format: "webm", codec: "vp9", smoothing: "auto", encoder: "auto", verify: true, shortSide: 720, fps: 30, profile: "balanced", audioQuality: "original", musicVolume: 1, fadeOut: 0, videoSoundVolume: 0, watermark: false },
  ...over,
});

test("after a crash, a job that was running comes back as interrupted with a way to retry", async () => {
  _resetQueueForTests();
  const running = job({ status: "running", progress: 0.4 });
  const done = job({ status: "done", progress: 1, result: { ext: "webm", size: 5, opfsName: "x.webm", durationSec: 3 } });
  const memOnly = job({ status: "done", progress: 1, result: { ext: "webm", size: 5, opfsName: null, durationSec: 3 } });
  await saveIndex([running, done, memOnly]);
  await restoreQueue();
  const jobs = useQueueStore.getState().jobs;
  assert.equal(jobs.find((j) => j.id === running.id)?.status, "interrupted");
  assert.match(jobs.find((j) => j.id === running.id)?.error ?? "", /Retry/);
  assert.ok(jobs.find((j) => j.id === done.id), "a finished export stored on disk is kept");
  assert.equal(jobs.find((j) => j.id === memOnly.id), undefined, "a result that only lived in memory can't come back");
});

test("a queued job whose saved data is gone fails with a clear message instead of hanging the queue", async () => {
  _resetQueueForTests();
  const orphan = job({ status: "queued" });
  const after = job({ status: "cancelled" });
  await saveIndex([orphan, after]);
  await restoreQueue();
  await new Promise((r) => setTimeout(r, 100));
  const j = useQueueStore.getState().jobs.find((x) => x.id === orphan.id);
  assert.equal(j?.status, "failed");
  assert.equal(j?.errorCode, "missing-data");
});

// ---- diagnostics --------------------------------------------------------------------------------

test("errors are logged, capped, de-noised, and the report includes them", () => {
  for (let i = 0; i < 80; i++) logError("test", new Error(`boom ${i}`));
  logError("test", new Error("ResizeObserver loop completed with undelivered notifications."));
  assert.equal(recentErrors().length, 50);
  assert.ok(!recentErrors().some((e) => /ResizeObserver/.test(e.message)));
  const report = diagnosticsReport({ section: "unit test" });
  assert.match(report, /boom 79/);
  assert.match(report, /section: unit test/);
});
