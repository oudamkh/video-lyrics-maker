import { describe, expect, it } from "vitest";
import { safeFileName } from "./filename";

describe("safeFileName", () => {
  it("keeps Khmer and other non-Latin titles (the old ASCII-only filter erased them)", () => {
    expect(safeFileName("បទចម្រៀង")).toBe("បទចម្រៀង");
    expect(safeFileName("夜に駆ける – YOASOBI")).toBe("夜に駆ける – YOASOBI");
  });
  it("strips characters filesystems reject", () => {
    expect(safeFileName('a/b\\c:d*e?"f<g>h|i')).toBe("abcdefghi");
  });
  it("falls back when nothing usable is left", () => {
    expect(safeFileName("///")).toBe("lyric-video");
    expect(safeFileName(null)).toBe("lyric-video");
    expect(safeFileName("...", "lyrics")).toBe("lyrics");
  });
  it("trims trailing dots and spaces and caps the length", () => {
    expect(safeFileName("song. . ")).toBe("song");
    expect(Array.from(safeFileName("x".repeat(300))).length).toBe(80);
  });
});
