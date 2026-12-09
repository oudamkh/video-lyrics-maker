import { describe, expect, it } from "vitest";
import { isJobRecord, jobLabel, nextQueued, pruneFinished, recoverAfterReload, type JobRecord } from "./queue-core";

const opts = { format: "webm", shortSide: 1080, fps: 30 } as JobRecord["opts"];
const job = (id: string, status: JobRecord["status"], createdAt: number): JobRecord => ({
  id,
  title: id,
  createdAt,
  status,
  progress: 0.5,
  elapsed: 10,
  total: 20,
  aspect: "16:9",
  opts,
  label: "",
});

describe("nextQueued", () => {
  it("returns the oldest waiting job", () => {
    expect(nextQueued([job("b", "queued", 2), job("a", "queued", 1)])?.id).toBe("a");
  });
  it("returns nothing while a job is running, so exports never overlap", () => {
    expect(nextQueued([job("a", "running", 1), job("b", "queued", 2)])).toBeUndefined();
  });
  it("skips finished and failed jobs", () => {
    expect(nextQueued([job("a", "done", 1), job("b", "error", 2)])).toBeUndefined();
  });
});

describe("recoverAfterReload", () => {
  it("marks queued and running jobs interrupted and leaves the rest alone", () => {
    const out = recoverAfterReload([job("q", "queued", 1), job("r", "running", 2), job("d", "done", 3), job("e", "error", 4)]);
    expect(out.map((j) => j.status)).toEqual(["interrupted", "interrupted", "done", "error"]);
    expect(out[1]).toMatchObject({ progress: 0, elapsed: 0 });
  });
});

describe("pruneFinished", () => {
  it("keeps the newest finished videos and reports the rest for deletion", () => {
    const jobs = [job("old", "done", 1), job("mid", "done", 2), job("new", "done", 3), job("err", "error", 0)];
    const { jobs: kept, dropped } = pruneFinished(jobs, 2);
    expect(dropped).toEqual(["old"]);
    expect(kept.map((j) => j.id)).toEqual(["mid", "new", "err"]);
  });
  it("never touches unfinished jobs", () => {
    expect(pruneFinished([job("q", "queued", 1)], 0).dropped).toEqual([]);
  });
});

describe("isJobRecord", () => {
  it("accepts a real record and rejects junk from storage", () => {
    expect(isJobRecord(job("a", "done", 1))).toBe(true);
    expect(isJobRecord(null)).toBe(false);
    expect(isJobRecord({ id: "x" })).toBe(false);
    expect(isJobRecord({ ...job("a", "done", 1), status: "bogus" })).toBe(false);
  });
});

describe("jobLabel", () => {
  it("summarises the settings", () => {
    expect(jobLabel(opts, "16:9")).toBe("1080p · 30 fps · WEBM · 16:9");
  });
});
