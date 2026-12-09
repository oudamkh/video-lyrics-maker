import { create } from "zustand";
import type { AspectKey, BackgroundConfig, LyricStyle } from "@/types/style";

export const DEFAULT_STYLE: LyricStyle = {
  font: "sans",
  sizePct: 7,
  weight: 800,
  color: "#ffffff",
  highlightColor: "#f2b84b",
  highlight: "word",
  outline: 0,
  outlineColor: "#000000",
  shadow: 14,
  align: "center",
  posX: 0.5,
  posY: 0.5,
  maxWidth: 0.82,
  lineHeight: 1.25,
  uppercase: false,
  showNext: true,
  fade: 0.15,
};

export const DEFAULT_BACKGROUND: BackgroundConfig = {
  kind: "color",
  color: "#14131a",
  dim: 0.35,
  url: null,
  fileName: null,
  file: null,
};

interface StyleState {
  style: LyricStyle;
  background: BackgroundConfig;
  aspect: AspectKey;
  setStyle: (patch: Partial<LyricStyle>) => void;
  resetStyle: () => void;
  setBackground: (patch: Partial<BackgroundConfig>) => void;
  setBackgroundFile: (file: File) => void;
  clearBackgroundFile: () => void;
  setAspect: (a: AspectKey) => void;
  /** Apply a template: its style over the defaults, plus background colour and darkening. */
  applyTemplate: (style: Partial<LyricStyle>, bg: { color: string; dim: number }) => void;
  /** Load a saved project's look. */
  restore: (p: {
    style: Partial<LyricStyle>;
    color: string;
    dim: number;
    file: File | null;
    aspect: AspectKey;
  }) => void;
  reset: () => void;
}

export const useStyleStore = create<StyleState>((set, get) => ({
  style: DEFAULT_STYLE,
  background: DEFAULT_BACKGROUND,
  aspect: "16:9",
  setStyle: (patch) => set((s) => ({ style: { ...s.style, ...patch } })),
  resetStyle: () => set({ style: DEFAULT_STYLE }),
  setBackground: (patch) => set((s) => ({ background: { ...s.background, ...patch } })),
  setBackgroundFile: (file) => {
    const prev = get().background.url;
    if (prev) URL.revokeObjectURL(prev);
    const kind = file.type.startsWith("video/") ? "video" : "image";
    set((s) => ({
      background: { ...s.background, kind, url: URL.createObjectURL(file), fileName: file.name, file },
    }));
  },
  clearBackgroundFile: () => {
    const prev = get().background.url;
    if (prev) URL.revokeObjectURL(prev);
    set((s) => ({ background: { ...s.background, kind: "color", url: null, fileName: null, file: null } }));
  },
  setAspect: (aspect) => set({ aspect }),
  applyTemplate: (style, bg) =>
    set((s) => ({
      style: { ...DEFAULT_STYLE, ...style },
      background: { ...s.background, color: bg.color, dim: bg.dim },
    })),
  restore: ({ style, color, dim, file, aspect }) => {
    const prev = get().background.url;
    if (prev) URL.revokeObjectURL(prev);
    set({
      style: { ...DEFAULT_STYLE, ...style },
      aspect,
      background: {
        kind: file ? (file.type.startsWith("video/") ? "video" : "image") : "color",
        color,
        dim,
        url: file ? URL.createObjectURL(file) : null,
        fileName: file?.name ?? null,
        file,
      },
    });
  },
  reset: () => {
    const prev = get().background.url;
    if (prev) URL.revokeObjectURL(prev);
    set({ style: DEFAULT_STYLE, background: DEFAULT_BACKGROUND, aspect: "16:9" });
  },
}));
