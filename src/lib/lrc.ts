import type { LyricLine } from "@/types/lyrics";
import { formatLrcTime } from "./time";

const TS = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const META = /^\[([a-z]+):(.*)\]$/i;
const META_KEYS = ["ti", "ar", "al", "by", "offset", "length"];

export const newId = () => crypto.randomUUID();

export interface ParsedLrc {
  lines: LyricLine[];
  meta: Record<string, string>;
}

/** Fills each timed line's `end` from the next timed line (or the track end). */
export function applyEnds(lines: LyricLine[], duration?: number | null): LyricLine[] {
  const timed = lines.filter((l) => l.start !== null);
  return lines.map((line) => {
    if (line.start === null) return { ...line, end: null, endManual: false };
    if (line.endManual && line.end !== null && line.end > line.start) return line;
    const next = timed.find((l) => (l.start as number) > (line.start as number));
    const end = next?.start ?? (duration && duration > line.start ? duration : line.start + 4);
    return { ...line, end };
  });
}

/** Accepts LRC (multi-timestamp lines, metadata tags, offset) or plain text. */
export function parseLrc(source: string, duration?: number | null): ParsedLrc {
  const meta: Record<string, string> = {};
  const lines: LyricLine[] = [];

  for (const raw of source.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;

    const stamps = [...row.matchAll(TS)];
    if (stamps.length === 0) {
      const m = row.match(META);
      if (m && META_KEYS.includes(m[1].toLowerCase())) {
        meta[m[1].toLowerCase()] = m[2].trim();
      } else {
        lines.push({ id: newId(), text: row, start: null, end: null });
      }
      continue;
    }

    const text = row.replace(TS, "").trim();
    for (const s of stamps) {
      const frac = s[3] ? Number(`0.${s[3]}`) : 0;
      lines.push({
        id: newId(),
        text,
        start: Number(s[1]) * 60 + Number(s[2]) + frac,
        end: null,
      });
    }
  }

  // LRC offset: positive value makes lyrics appear sooner.
  const offset = meta.offset ? Number(meta.offset) / 1000 : 0;
  if (offset) {
    for (const l of lines) {
      if (l.start !== null) l.start = Math.max(0, l.start - offset);
    }
  }

  const allTimed = lines.length > 0 && lines.every((l) => l.start !== null);
  if (allTimed) lines.sort((a, b) => (a.start as number) - (b.start as number));

  return { lines: applyEnds(lines, duration), meta };
}

export function serializeLrc(lines: LyricLine[], meta: Record<string, string> = {}): string {
  const header = Object.entries(meta)
    .filter(([k]) => k !== "offset")
    .map(([k, v]) => `[${k}:${v}]`);
  const body = lines.map((l) =>
    l.start === null ? l.text : `[${formatLrcTime(l.start)}]${l.text}`,
  );
  return [...header, ...body].join("\n") + "\n";
}
