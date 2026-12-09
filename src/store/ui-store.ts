import { create } from "zustand";

/** Cross-component UI switches that keyboard shortcuts and menus both need. */
interface UiState {
  exportOpen: boolean;
  shortcutsOpen: boolean;
  metricsOpen: boolean;
  versionsOpen: boolean;
  /** where the real-time recorder shows its live canvas, when the export dialog is open */
  exportMount: HTMLElement | null;
  setExportMount: (el: HTMLElement | null) => void;
  setExportOpen: (v: boolean) => void;
  setShortcutsOpen: (v: boolean) => void;
  toggleMetrics: () => void;
  setVersionsOpen: (v: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  exportOpen: false,
  shortcutsOpen: false,
  metricsOpen: false,
  versionsOpen: false,
  exportMount: null,
  setExportMount: (exportMount) => set({ exportMount }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  toggleMetrics: () => set((s) => ({ metricsOpen: !s.metricsOpen })),
  setVersionsOpen: (versionsOpen) => set({ versionsOpen }),
}));
