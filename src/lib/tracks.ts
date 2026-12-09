import type { LyricLine, Track } from "@/types/lyrics";
import type { LyricStyle } from "@/types/style";
import type { Layer } from "@/lib/render/frame";
import { DEFAULT_STYLE } from "@/store/style-store";

export const MAX_TRACKS = 8;

export function makeTrack(name: string, style: LyricStyle = DEFAULT_STYLE, lines: LyricLine[] = []): Track {
  return { id: crypto.randomUUID(), name, visible: true, lines, lrcMeta: {}, style };
}

export function defaultTrack(): Track {
  return { ...makeTrack("Lyrics"), id: "main" };
}

/** A new track starts smaller and lower, ready for a translation or credits. */
export function secondaryStyle(base: LyricStyle): LyricStyle {
  return {
    ...base,
    sizePct: Math.max(3, Math.round(base.sizePct * 0.65 * 2) / 2),
    posY: Math.min(0.9, base.posY + 0.25), // clear of the main track's dimmed next-line preview
    highlight: "none",
    showNext: false,
    weight: Math.min(base.weight, 600),
  };
}

export function layersFromTracks(tracks: Track[]): Layer[] {
  return tracks.filter((t) => t.visible).map((t) => ({ lines: t.lines, style: t.style }));
}

/** Unique "Name 2" style naming. */
export function uniqueName(name: string, tracks: Track[]): string {
  const taken = new Set(tracks.map((t) => t.name));
  if (!taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}
