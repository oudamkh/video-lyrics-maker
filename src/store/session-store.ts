import { create } from "zustand";
import type { EditorRole } from "@/lib/project/recovery";

export type SessionPhase = "checking" | "prompt" | "ready";
export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface SessionState {
  phase: SessionPhase;
  /** what's waiting in IndexedDB, shown in the resume prompt */
  saved: { title: string | null; savedAt: number; lineCount: number } | null;
  status: SaveStatus;
  lastSavedAt: number | null;
  error: string | null;
  busy: boolean;
  /** only the primary tab autosaves; a second tab would overwrite the first's session */
  role: EditorRole;
  /** the last session ended without a clean close */
  crashed: boolean;
  /** something worth telling the person that isn't an error */
  notice: string | null;
  /** a saved session was unreadable and a copy was set aside */
  damaged: boolean;
}

export const useSessionStore = create<SessionState>(() => ({
  phase: "checking",
  saved: null,
  status: "idle",
  lastSavedAt: null,
  error: null,
  busy: false,
  role: "primary",
  crashed: false,
  notice: null,
  damaged: false,
}));
