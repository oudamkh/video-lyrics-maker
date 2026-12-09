import { create } from "zustand";
import type { AudioMeta, EditorMode, LyricLine, Track } from "@/types/lyrics";
import type { LyricStyle } from "@/types/style";
import { applyEnds, newId, parseLrc } from "@/lib/lrc";
import { defaultTrack, makeTrack, MAX_TRACKS, secondaryStyle, uniqueName } from "@/lib/tracks";
import { usePlayerStore } from "./player-store";

interface ProjectState {
  audioUrl: string | null;
  audioName: string | null;
  audioFile: File | null;
  meta: AudioMeta | null;
  /** Every layer of lyrics. `lines` and `lrcMeta` below mirror the active one so editors stay simple. */
  tracks: Track[];
  activeTrackId: string;
  lrcMeta: Record<string, string>;
  lines: LyricLine[];
  mode: EditorMode;
  syncIndex: number;

  setAudio: (file: File, meta: AudioMeta) => void;
  clearAudio: () => void;
  /** Replace all tracks wholesale (project load, undo). Keeps stored end times. */
  hydrateTracks: (p: { tracks: Track[]; activeTrackId: string; keepMode?: boolean }) => void;
  addTrack: (name?: string) => string;
  removeTrack: (id: string) => void;
  renameTrack: (id: string, name: string) => void;
  setTrackVisible: (id: string, visible: boolean) => void;
  setActiveTrack: (id: string) => void;
  moveTrack: (id: string, dir: -1 | 1) => void;
  /** Used by the style sync: the working style belongs to the active track. */
  setActiveTrackStyle: (style: LyricStyle) => void;
  /** Back to an empty project. */
  reset: () => void;
  importLyrics: (source: string) => void;
  addLine: () => void;
  updateText: (id: string, text: string) => void;
  removeLine: (id: string) => void;
  clearTimes: () => void;
  /** Set explicit start/end (seconds) for one line. Clamped to the track and a minimum length. */
  setLineTimes: (id: string, start: number, end: number) => void;
  setMode: (mode: EditorMode) => void;
  setSyncIndex: (i: number) => void;
  /** Stamp the current line at the playhead and advance. */
  stamp: () => void;
  /** Un-stamp the previous line and jump back just before it. */
  stepBack: () => void;
}

const withEnds = (lines: LyricLine[]) => applyEnds(lines, usePlayerStore.getState().duration);

const initialTrack = defaultTrack();

/** Write new lines / metadata into the active track and its mirror in one update. */
function writeActive(
  s: ProjectState,
  patch: { lines?: LyricLine[]; lrcMeta?: Record<string, string> },
): Pick<ProjectState, "tracks"> & Partial<Pick<ProjectState, "lines" | "lrcMeta">> {
  return {
    tracks: s.tracks.map((t) => (t.id === s.activeTrackId ? { ...t, ...patch } : t)),
    ...patch,
  };
}

const firstUntimed = (lines: LyricLine[]) => Math.max(0, lines.findIndex((l) => l.start === null));

export const useProjectStore = create<ProjectState>((set, get) => ({
  audioUrl: null,
  audioName: null,
  audioFile: null,
  meta: null,
  tracks: [initialTrack],
  activeTrackId: initialTrack.id,
  lrcMeta: {},
  lines: [],
  mode: "edit",
  syncIndex: 0,

  setAudio: (file, meta) => {
    const prev = get();
    if (prev.audioUrl) URL.revokeObjectURL(prev.audioUrl);
    if (prev.meta?.coverUrl) URL.revokeObjectURL(prev.meta.coverUrl);
    set({ audioUrl: URL.createObjectURL(file), audioName: file.name, audioFile: file, meta });
  },

  clearAudio: () => {
    const prev = get();
    if (prev.audioUrl) URL.revokeObjectURL(prev.audioUrl);
    if (prev.meta?.coverUrl) URL.revokeObjectURL(prev.meta.coverUrl);
    set({ audioUrl: null, audioName: null, audioFile: null, meta: null });
  },

  hydrateTracks: ({ tracks, activeTrackId, keepMode }) => {
    const list = tracks.length ? tracks : [defaultTrack()];
    const active = list.find((t) => t.id === activeTrackId) ?? list[0];
    set((s) => ({
      tracks: list,
      activeTrackId: active.id,
      lines: active.lines,
      lrcMeta: active.lrcMeta,
      // loading a project starts on the Lyrics tab; undo / redo stay on whichever tab you're in
      mode: keepMode ? s.mode : "edit",
      syncIndex: firstUntimed(active.lines),
    }));
  },

  reset: () => {
    get().clearAudio();
    const t = defaultTrack();
    set({ tracks: [t], activeTrackId: t.id, lines: [], lrcMeta: {}, mode: "edit", syncIndex: 0 });
  },

  addTrack: (name) => {
    const s = get();
    if (s.tracks.length >= MAX_TRACKS) return s.activeTrackId;
    const base = s.tracks.find((t) => t.id === s.activeTrackId) ?? s.tracks[0];
    const track = makeTrack(uniqueName(name ?? "Translation", s.tracks), secondaryStyle(base.style));
    set({ tracks: [...s.tracks, track], activeTrackId: track.id, lines: [], lrcMeta: {}, syncIndex: 0 });
    return track.id;
  },

  removeTrack: (id) => {
    const s = get();
    if (s.tracks.length <= 1) return;
    const tracks = s.tracks.filter((t) => t.id !== id);
    if (id !== s.activeTrackId) return set({ tracks });
    const next = tracks[Math.max(0, s.tracks.findIndex((t) => t.id === id) - 1)];
    set({ tracks, activeTrackId: next.id, lines: next.lines, lrcMeta: next.lrcMeta, syncIndex: firstUntimed(next.lines) });
  },

  renameTrack: (id, name) =>
    set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, name: name.slice(0, 80) } : t)) })),

  setTrackVisible: (id, visible) =>
    set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, visible } : t)) })),

  setActiveTrack: (id) => {
    const s = get();
    const t = s.tracks.find((x) => x.id === id);
    if (!t || id === s.activeTrackId) return;
    set({ activeTrackId: id, lines: t.lines, lrcMeta: t.lrcMeta, syncIndex: firstUntimed(t.lines) });
  },

  moveTrack: (id, dir) =>
    set((s) => {
      const i = s.tracks.findIndex((t) => t.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= s.tracks.length) return {};
      const tracks = [...s.tracks];
      [tracks[i], tracks[j]] = [tracks[j], tracks[i]];
      return { tracks };
    }),

  setActiveTrackStyle: (style) =>
    set((s) => ({ tracks: s.tracks.map((t) => (t.id === s.activeTrackId ? { ...t, style } : t)) })),

  importLyrics: (source) => {
    const { lines, meta } = parseLrc(source, usePlayerStore.getState().duration);
    set((s) => ({ ...writeActive(s, { lines, lrcMeta: meta }), syncIndex: firstUntimed(lines) }));
  },

  addLine: () =>
    set((s) => writeActive(s, { lines: [...s.lines, { id: newId(), text: "", start: null, end: null }] })),

  updateText: (id, text) =>
    set((s) => writeActive(s, { lines: s.lines.map((l) => (l.id === id ? { ...l, text } : l)) })),

  removeLine: (id) =>
    set((s) => {
      const lines = withEnds(s.lines.filter((l) => l.id !== id));
      return { ...writeActive(s, { lines }), syncIndex: Math.min(s.syncIndex, Math.max(0, lines.length - 1)) };
    }),

  clearTimes: () =>
    set((s) => ({
      ...writeActive(s, { lines: s.lines.map((l) => ({ ...l, start: null, end: null, endManual: false })) }),
      syncIndex: 0,
    })),

  setLineTimes: (id, start, end) =>
    set((s) => {
      const dur = usePlayerStore.getState().duration;
      const MIN = 0.1;
      let a = Math.max(0, start);
      let b = Math.max(end, a + MIN);
      if (dur > 0) {
        b = Math.min(b, dur);
        a = Math.min(a, b - MIN);
      }
      let lines = s.lines.map((l) =>
        l.id === id ? { ...l, start: a, end: b, endManual: true } : l,
      );
      // Keep list order in step with time once everything is timed.
      if (lines.every((l) => l.start !== null)) {
        lines = [...lines].sort((x, y) => (x.start as number) - (y.start as number));
      }
      return writeActive(s, { lines: withEnds(lines) });
    }),

  setMode: (mode) => set({ mode }),
  setSyncIndex: (syncIndex) => set({ syncIndex }),

  stamp: () => {
    const { lines, syncIndex } = get();
    if (syncIndex >= lines.length) return;
    const t = usePlayerStore.getState().now();
    const next = lines.map((l, i) => (i === syncIndex ? { ...l, start: t } : l));
    set((s) => ({ ...writeActive(s, { lines: withEnds(next) }), syncIndex: syncIndex + 1 }));
  },

  stepBack: () => {
    const { lines, syncIndex } = get();
    const target = Math.max(0, syncIndex - 1);
    const prevStart = lines[target]?.start ?? null;
    const next = lines.map((l, i) => (i === target ? { ...l, start: null } : l));
    set((s) => ({ ...writeActive(s, { lines: withEnds(next) }), syncIndex: target }));
    if (prevStart !== null) usePlayerStore.getState().seek(prevStart - 1.5);
  },
}));
