import { create } from "zustand";
import type { WatermarkConfig } from "@/types/style";

export const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: "Made with Lyrics Video Studio",
  position: "bottom-right",
  opacity: 0.7,
  sizePct: 2.4,
  when: "always",
  seconds: 6,
  showInPreview: true,
};

export const WATERMARK_PRESETS: { label: string; text: string }[] = [
  { label: "Made with Lyrics Video Studio", text: "Made with Lyrics Video Studio" },
  { label: "Copyright notice", text: `© ${new Date().getFullYear()} Your name. All rights reserved.` },
  { label: "Licensed to", text: "Licensed to Your name" },
  { label: "Music credit", text: "Music: Title by Artist" },
];

interface WatermarkState {
  config: WatermarkConfig;
  /** the logo is a brand asset kept in this browser, not part of project files */
  logo: File | null;
  set: (patch: Partial<WatermarkConfig>) => void;
  setLogo: (f: File | null) => void;
  /** load a project's saved settings */
  restore: (c: WatermarkConfig) => void;
}

export const useWatermarkStore = create<WatermarkState>((set) => ({
  config: DEFAULT_WATERMARK,
  logo: null,
  set: (patch) => set((s) => ({ config: { ...s.config, ...patch } })),
  setLogo: (logo) => set({ logo }),
  restore: (config) => set({ config }),
}));
