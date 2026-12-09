import { create } from "zustand";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { Track } from "@/types/lyrics";
import type { AspectKey } from "@/types/style";

/**
 * What undo restores: every track (lines, timing, style), the background colour and darkening,
 * and the video shape. Media files and playback position are deliberately not part of it.
 * Snapshots share structure with the live state, so keeping many of them costs little memory.
 */
export interface HistorySnapshot {
  tracks: Track[];
  activeTrackId: string;
  bgColor: string;
  bgDim: number;
  aspect: AspectKey;
}

export const HISTORY_LIMIT = 100;
export const HISTORY_DEBOUNCE_MS = 400;

export function takeSnapshot(): HistorySnapshot {
  const p = useProjectStore.getState();
  const s = useStyleStore.getState();
  return {
    tracks: p.tracks,
    activeTrackId: p.activeTrackId,
    bgColor: s.background.color,
    bgDim: s.background.dim,
    aspect: s.aspect,
  };
}

/** Same content? Which track is selected is navigation, not an edit, so it's ignored. */
export const sameContent = (a: HistorySnapshot, b: HistorySnapshot) =>
  a.tracks === b.tracks && a.bgColor === b.bgColor && a.bgDim === b.bgDim && a.aspect === b.aspect;

interface HistoryState {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  current: HistorySnapshot | null;
}

export const useHistoryStore = create<HistoryState>(() => ({ past: [], future: [], current: null }));

let applying = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let installed = false;
let debounceMs = HISTORY_DEBOUNCE_MS;

function apply(snap: HistorySnapshot) {
  applying = true;
  try {
    useProjectStore.getState().hydrateTracks({ tracks: snap.tracks, activeTrackId: snap.activeTrackId, keepMode: true });
    const active = snap.tracks.find((t) => t.id === snap.activeTrackId) ?? snap.tracks[0];
    const style = useStyleStore.getState();
    useStyleStore.setState({
      style: active.style,
      aspect: snap.aspect,
      background: { ...style.background, color: snap.bgColor, dim: snap.bgDim },
    });
  } finally {
    applying = false;
  }
}

/** Turn whatever has changed since the last entry into a history entry. */
export function commitHistory() {
  clearTimeout(timer);
  timer = undefined;
  const { current, past } = useHistoryStore.getState();
  const snap = takeSnapshot();
  if (!current) return useHistoryStore.setState({ current: snap });
  if (sameContent(current, snap)) {
    if (current.activeTrackId !== snap.activeTrackId) useHistoryStore.setState({ current: snap });
    return;
  }
  useHistoryStore.setState({
    past: [...past, current].slice(-HISTORY_LIMIT),
    future: [],
    current: snap,
  });
}

export function undo(): boolean {
  commitHistory(); // an edit in progress becomes its own step first
  const { past, future, current } = useHistoryStore.getState();
  if (!past.length || !current) return false;
  const prev = past[past.length - 1];
  useHistoryStore.setState({ past: past.slice(0, -1), future: [...future, current], current: prev });
  apply(prev);
  return true;
}

export function redo(): boolean {
  commitHistory();
  const { past, future, current } = useHistoryStore.getState();
  if (!future.length || !current) return false;
  const next = future[future.length - 1];
  useHistoryStore.setState({ past: current ? [...past, current] : past, future: future.slice(0, -1), current: next });
  apply(next);
  return true;
}

/** Forget history and treat the present state as the starting point (after open / new / resume). */
export function resetHistory() {
  clearTimeout(timer);
  timer = undefined;
  useHistoryStore.setState({ past: [], future: [], current: takeSnapshot() });
}

/** Start watching the stores. Rapid edits (typing, dragging a slider) merge into one step. */
export function installHistory(opts: { debounceMs?: number } = {}) {
  if (installed) return;
  installed = true;
  debounceMs = opts.debounceMs ?? HISTORY_DEBOUNCE_MS;
  resetHistory();

  const schedule = () => {
    if (applying) return;
    clearTimeout(timer);
    timer = setTimeout(commitHistory, debounceMs);
  };
  useProjectStore.subscribe((s, prev) => {
    if (s.tracks !== prev.tracks || s.activeTrackId !== prev.activeTrackId) schedule();
  });
  useStyleStore.subscribe((s, prev) => {
    if (s.background.color !== prev.background.color || s.background.dim !== prev.background.dim || s.aspect !== prev.aspect)
      schedule();
  });
}

/** Test helper: lets installHistory run again with different settings. */
export function _uninstallHistoryForTests() {
  installed = false;
  clearTimeout(timer);
}
