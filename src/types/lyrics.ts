import type { LyricStyle } from "./style";

export interface LyricLine {
  id: string;
  text: string;
  /** seconds; null = not yet timed */
  start: number | null;
  /** seconds; derived from the next line's start unless endManual */
  end: number | null;
  /** true once the user has set the end (timeline resize / numeric input) */
  endManual?: boolean;
}

export interface AudioMeta {
  title: string;
  artist: string | null;
  album: string | null;
  duration: number | null;
  bitrate: number | null;
  sampleRate: number | null;
  /** the song's own audio codec as the tag reader names it, e.g. "AAC", "Opus", "MPEG 1 Layer 3" */
  codec: string | null;
  coverUrl: string | null;
}

export type EditorMode = "edit" | "sync" | "style" | "background" | "templates" | "tracks";

/** One layer of lyrics (main lyrics, a translation, credits…) with its own timing and look. */
export interface Track {
  id: string;
  name: string;
  visible: boolean;
  lines: LyricLine[];
  lrcMeta: Record<string, string>;
  style: LyricStyle;
}
