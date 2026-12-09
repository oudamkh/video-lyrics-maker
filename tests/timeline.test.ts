import { test } from "node:test";
import assert from "node:assert/strict";
import { fpsFraction, gopFrames, makeFrameGrid, sampleIndexes, smoothingSamples } from "@/lib/export-engine/timeline";
import { avcCandidates, avcLevel, av1Candidate, vp9Candidate } from "@/lib/export-engine/codecs";
import { FPS_OPTIONS } from "@/lib/export/formats";
import { psnr } from "@/lib/export-engine/verify";

test("a whole number of frames doesn't get an extra one; a partial frame is covered", () => {
  assert.equal(makeFrameGrid(8, 30).frameCount, 240);
  assert.equal(makeFrameGrid(8.0001, 30).frameCount, 241);
  assert.equal(makeFrameGrid(8.05, 30).frameCount, 242);
  assert.equal(makeFrameGrid(0, 30).frameCount, 1, "never zero frames");
  assert.equal(makeFrameGrid(10, 29.97).frameCount, 300, "10 s at 29.97 is 299.7 → 300 frames");
});

test("broadcast rates are exact fractions, not rounded decimals", () => {
  assert.deepEqual(fpsFraction(29.97), { num: 30000, den: 1001 });
  assert.deepEqual(fpsFraction(23.976), { num: 24000, den: 1001 });
  assert.deepEqual(fpsFraction(59.94), { num: 60000, den: 1001 });
  assert.deepEqual(fpsFraction(25), { num: 25, den: 1 });
  assert.equal(makeFrameGrid(60, 29.97).time(30000), 1001, "30000 frames at 30000/1001 fps is exactly 1001 s");
});

test("timestamps strictly increase and durations add up to the total, for every offered frame rate", () => {
  for (const fps of FPS_OPTIONS) {
    const g = makeFrameGrid(240, fps);
    let sum = 0;
    for (let i = 0; i < g.frameCount; i++) {
      assert.ok(g.durationUs(i) > 0, `${fps}: frame ${i} has positive duration`);
      assert.equal(g.startUs(i + 1) - g.startUs(i), g.durationUs(i));
      sum += g.durationUs(i);
    }
    assert.equal(sum, g.startUs(g.frameCount) - g.startUs(0), `${fps}: durations sum to the span`);
    assert.equal(g.startUs(0), 0);
  }
});

test("frame durations only ever differ by one microsecond (rounding), never drift", () => {
  for (const fps of [29.97, 59.94, 23.976, 25, 30, 60]) {
    const g = makeFrameGrid(120, fps);
    const nominal = (g.den * 1e6) / g.num;
    for (let i = 0; i < g.frameCount; i++) assert.ok(Math.abs(g.durationUs(i) - nominal) <= 1, `${fps}: frame ${i} lasts ${g.durationUs(i)} µs vs ${nominal.toFixed(3)}`);
  }
});

test("no accumulated error: ten hours at 59.94 fps still lands within a microsecond of exact", () => {
  const g = makeFrameGrid(10 * 3600, 59.94);
  const last = g.frameCount - 1;
  assert.ok(Math.abs(g.startUs(last) - (last * 1001 * 1e6) / 60000) <= 0.5 + 1e-6);
  // adding 1/59.94 as a float 2 million times would not be: that's the drift this avoids
  let acc = 0; for (let i = 0; i < last; i++) acc += 1 / 59.94;
  assert.ok(Math.abs(acc * 1e6 - g.startUs(last)) > 1000, "naive float accumulation does drift by over a millisecond");
});

test("the grid is a pure function: the same inputs give identical timestamps", () => {
  const a = makeFrameGrid(213.37, 29.97), b = makeFrameGrid(213.37, 29.97);
  for (let i = 0; i < a.frameCount; i += 7) assert.equal(a.startUs(i), b.startUs(i));
});

test("keyframes fall on fixed frame numbers", () => {
  assert.equal(gopFrames(30), 60);
  assert.equal(gopFrames(29.97), 60);
  assert.equal(gopFrames(60), 120);
  assert.equal(gopFrames(15, 2), 30);
});

test("motion smoothing: auto leans on slow frame rates, can be forced, and 'off' is 1", () => {
  assert.equal(smoothingSamples("auto", 24), 4);
  assert.equal(smoothingSamples("auto", 29.97), 4);
  assert.equal(smoothingSamples("auto", 60), 2);
  assert.equal(smoothingSamples("off", 24), 1);
  assert.equal(smoothingSamples(8, 60), 8);
});

test("verification samples include the first and last frame and spread evenly", () => {
  const s = sampleIndexes(300, 6);
  assert.equal(s[0], 0); assert.equal(s[s.length - 1], 299);
  assert.equal(s.length, 6);
  assert.deepEqual(sampleIndexes(3, 6), [0, 1, 2]);
  assert.deepEqual(sampleIndexes(300, 6), sampleIndexes(300, 6));
});

test("H.264 asks for a level that allows the size and rate, in order High → Main → Baseline", () => {
  assert.equal(avcLevel(1280, 720, 30), 0x28);        // 4.0
  assert.equal(avcLevel(1920, 1080, 30), 0x28);       // 4.0 allows 1080p30 exactly
  assert.equal(avcLevel(1920, 1080, 60), 0x2a);       // 4.2
  assert.equal(avcLevel(2560, 1440, 60), 0x33);       // 5.1
  assert.equal(avcLevel(3840, 2160, 30), 0x33);       // 5.1
  assert.equal(avcLevel(3840, 2160, 60), 0x34);       // 5.2
  const c = avcCandidates(1920, 1080, 30);
  assert.deepEqual(c.map((x) => x.profile), ["High", "Main", "Constrained Baseline"]);
  assert.equal(c[0].string, "avc1.640028");
  assert.equal(c[2].string, "avc1.420028");
  assert.ok(c[2].boost > c[0].boost, "a less efficient profile is given more bitrate");
});

test("VP9 and AV1 strings scale with size and rate", () => {
  assert.equal(vp9Candidate(1280, 720, 30).string, "vp09.00.31.08");
  assert.equal(vp9Candidate(1920, 1080, 30).string, "vp09.00.41.08");
  assert.equal(vp9Candidate(3840, 2160, 60).string, "vp09.00.51.08");
  assert.equal(av1Candidate(1920, 1080, 30).string, "av01.0.08M.08");
  assert.equal(av1Candidate(1920, 1080, 60).string, "av01.0.09M.08");
  assert.equal(av1Candidate(3840, 2160, 60).string, "av01.0.13M.08");
});

test("psnr: identical = 100 dB, and it falls as images differ", () => {
  const a = new Uint8ClampedArray(400).fill(100);
  assert.equal(psnr(a, a), 100);
  const b = new Uint8ClampedArray(400).fill(110);
  const c = new Uint8ClampedArray(400).fill(140);
  assert.ok(psnr(a, b) > psnr(a, c));
  assert.ok(Math.abs(psnr(a, b) - 28.13) < 0.05, `${psnr(a, b)}`); // 10·log10(255²/100)
});

import { audioCopyPossible } from "@/lib/export-engine/support";
test("the song can be copied (no audio encoder needed) only when its codec fits the container", () => {
  assert.equal(audioCopyPossible("AAC", "mp4"), true);
  assert.equal(audioCopyPossible("MPEG-4/AAC LC", "mp4"), true);
  assert.equal(audioCopyPossible("MPEG 1 Layer 3", "mp4"), false, "MP3 is re-encoded for MP4");
  assert.equal(audioCopyPossible("Opus", "webm"), true);
  assert.equal(audioCopyPossible("Vorbis I", "webm"), true);
  assert.equal(audioCopyPossible("AAC", "webm"), false);
  assert.equal(audioCopyPossible(null, "mp4"), false);
});
