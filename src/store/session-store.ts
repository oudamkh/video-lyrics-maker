import { create } from "zustand";

export type SessionPhase = "checking" | "prompt" | "ready";
export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface SessionState {
  phase: SessionPhase;
  /** what's waiting in IndexedDB, shown in the resume prompt */
  saved: { title: string | null; savedAt: number; lineCount: number; usedBackup: boolean; hasPrevious: boolean } | null;
  /** the last session ended without closing cleanly */
  crashedBefore: boolean;
  status: SaveStatus;
  lastSavedAt: number | null;
  error: string | null;
  busy: boolean;
}

export const useSessionStore = create<SessionState>(() => ({
  phase: "checking",
  saved: null,
  crashedBefore: false,
  status: "idle",
  lastSavedAt: null,
  error: null,
  busy: false,
}));
