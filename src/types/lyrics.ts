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
  coverUrl: string | null;
}

export type EditorMode = "edit" | "sync" | "style" | "background" | "templates";
