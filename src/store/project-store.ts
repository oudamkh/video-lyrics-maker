import { create } from "zustand";
import type { AudioMeta, EditorMode, LyricLine } from "@/types/lyrics";
import { applyEnds, newId, parseLrc } from "@/lib/lrc";
import { usePlayerStore } from "./player-store";

interface ProjectState {
  audioUrl: string | null;
  audioName: string | null;
  audioFile: File | null;
  meta: AudioMeta | null;
  lrcMeta: Record<string, string>;
  lines: LyricLine[];
  mode: EditorMode;
  syncIndex: number;

  setAudio: (file: File, meta: AudioMeta) => void;
  clearAudio: () => void;
  /** Replace lyrics wholesale (project load). Keeps stored end times. */
  hydrate: (p: { lines: LyricLine[]; lrcMeta: Record<string, string> }) => void;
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

export const useProjectStore = create<ProjectState>((set, get) => ({
  audioUrl: null,
  audioName: null,
  audioFile: null,
  meta: null,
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

  hydrate: ({ lines, lrcMeta }) => {
    const idx = lines.findIndex((l) => l.start === null);
    set({ lines, lrcMeta, mode: "edit", syncIndex: idx < 0 ? 0 : idx });
  },

  reset: () => {
    get().clearAudio();
    set({ lines: [], lrcMeta: {}, mode: "edit", syncIndex: 0 });
  },

  importLyrics: (source) => {
    const { lines, meta } = parseLrc(source, usePlayerStore.getState().duration);
    set({ lines, lrcMeta: meta, syncIndex: lines.findIndex((l) => l.start === null) });
    if (get().syncIndex < 0) set({ syncIndex: 0 });
  },

  addLine: () =>
    set((s) => ({ lines: [...s.lines, { id: newId(), text: "", start: null, end: null }] })),

  updateText: (id, text) =>
    set((s) => ({ lines: s.lines.map((l) => (l.id === id ? { ...l, text } : l)) })),

  removeLine: (id) =>
    set((s) => {
      const lines = withEnds(s.lines.filter((l) => l.id !== id));
      return { lines, syncIndex: Math.min(s.syncIndex, Math.max(0, lines.length - 1)) };
    }),

  clearTimes: () =>
    set((s) => ({
      lines: s.lines.map((l) => ({ ...l, start: null, end: null, endManual: false })),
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
      return { lines: withEnds(lines) };
    }),

  setMode: (mode) => set({ mode }),
  setSyncIndex: (syncIndex) => set({ syncIndex }),

  stamp: () => {
    const { lines, syncIndex } = get();
    if (syncIndex >= lines.length) return;
    const t = usePlayerStore.getState().now();
    const next = lines.map((l, i) => (i === syncIndex ? { ...l, start: t } : l));
    set({ lines: withEnds(next), syncIndex: syncIndex + 1 });
  },

  stepBack: () => {
    const { lines, syncIndex } = get();
    const target = Math.max(0, syncIndex - 1);
    const prevStart = lines[target]?.start ?? null;
    const next = lines.map((l, i) => (i === target ? { ...l, start: null } : l));
    set({ lines: withEnds(next), syncIndex: target });
    if (prevStart !== null) usePlayerStore.getState().seek(prevStart - 1.5);
  },
}));
