import type { LyricStyle } from "@/types/style";

export const TEMPLATE_CATEGORIES = ["Basic", "Glow", "Retro", "Soft", "Minimal", "Bold", "Cinematic", "Social"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface Template {
  id: string;
  name: string;
  /** built-in templates are grouped; ones you save yourself have none */
  category?: TemplateCategory;
  style: Partial<LyricStyle>;
  background: { color: string; dim: number };
}

/** Each template is a delta over DEFAULT_STYLE. */
export const BUILTIN_TEMPLATES: Template[] = [
  { id: "classic",
    category: "Basic", name: "Classic", style: {}, background: { color: "#14131a", dim: 0.35 } },
  {
    id: "neon",
    category: "Glow",
    name: "Neon night",
    style: { font: "rounded", weight: 900, sizePct: 7.5, color: "#e9d5ff", highlightColor: "#22d3ee", shadow: 32 },
    background: { color: "#0b0620", dim: 0.2 },
  },
  {
    id: "sunset",
    category: "Soft",
    name: "Sunset",
    style: { weight: 900, sizePct: 7.5, color: "#fff7ed", highlightColor: "#fb7185", shadow: 18 },
    background: { color: "#3b0f2e", dim: 0.2 },
  },
  {
    id: "paper",
    category: "Minimal",
    name: "Paper",
    style: { font: "serif", weight: 600, sizePct: 6.5, color: "#1f1b16", highlightColor: "#b4232a", shadow: 0 },
    background: { color: "#f5efe3", dim: 0 },
  },
  {
    id: "arcade",
    category: "Bold",
    name: "Arcade",
    style: {
      font: "display",
      weight: 900,
      uppercase: true,
      sizePct: 9,
      lineHeight: 1.15,
      color: "#ffffff",
      highlightColor: "#ffd400",
      outline: 6,
      outlineColor: "#000000",
      shadow: 0,
    },
    background: { color: "#1d4ed8", dim: 0.1 },
  },
  {
    id: "cinema",
    category: "Cinematic",
    name: "Cinema",
    style: {
      font: "serif",
      weight: 400,
      sizePct: 5,
      posY: 0.84,
      maxWidth: 0.7,
      color: "#f4f4f5",
      highlightColor: "#fde68a",
      highlight: "line",
      showNext: false,
      fade: 0.3,
      shadow: 10,
    },
    background: { color: "#000000", dim: 0.5 },
  },
  {
    id: "typewriter",
    category: "Minimal",
    name: "Typewriter",
    style: {
      font: "mono",
      weight: 600,
      align: "left",
      sizePct: 5.5,
      lineHeight: 1.4,
      color: "#d1fae5",
      highlightColor: "#4ade80",
      shadow: 0,
    },
    background: { color: "#06130d", dim: 0.2 },
  },
  {
    id: "handwritten",
    category: "Soft",
    name: "Handwritten",
    style: { font: "script", weight: 400, sizePct: 10, lineHeight: 1.2, color: "#fffbeb", highlightColor: "#fda4af", shadow: 12 },
    background: { color: "#1e293b", dim: 0.25 },
  },
  // ---- more looks
  {
    id: "lofi", category: "Soft", name: "Lo-fi",
    style: { font: "rounded", weight: 600, sizePct: 6.5, posY: 0.55, color: "#f5e6d3", highlightColor: "#e9a87c", shadow: 8 },
    background: { color: "#2b2233", dim: 0.2 },
  },
  {
    id: "synthwave", category: "Retro", name: "Synthwave",
    style: { font: "display", weight: 900, uppercase: true, sizePct: 8.5, color: "#ffe3f3", highlightColor: "#ff2bd6", outline: 3, outlineColor: "#3b0a5c", shadow: 36, lineHeight: 1.15 },
    background: { color: "#1a0533", dim: 0.1 },
  },
  {
    id: "goldluxe", category: "Cinematic", name: "Gold luxe",
    style: { font: "serif", weight: 700, sizePct: 7, color: "#f7e7b4", highlightColor: "#ffd24d", shadow: 14, fade: 0.25 },
    background: { color: "#0b0b0b", dim: 0.2 },
  },
  {
    id: "ocean", category: "Soft", name: "Ocean",
    style: { font: "rounded", weight: 800, color: "#e6fbff", highlightColor: "#38bdf8", shadow: 18 },
    background: { color: "#04283f", dim: 0.2 },
  },
  {
    id: "forest", category: "Soft", name: "Forest",
    style: { font: "serif", weight: 600, sizePct: 6.8, color: "#eaf4e1", highlightColor: "#86efac", shadow: 12 },
    background: { color: "#0f2a1a", dim: 0.2 },
  },
  {
    id: "pastel", category: "Soft", name: "Pastel pop",
    style: { font: "rounded", weight: 900, sizePct: 7.5, color: "#5b3a74", highlightColor: "#ff4f95", shadow: 0 },
    background: { color: "#ffe8f3", dim: 0 },
  },
  {
    id: "comic", category: "Bold", name: "Comic",
    style: { font: "display", weight: 900, uppercase: true, sizePct: 9.5, lineHeight: 1.1, color: "#ffffff", highlightColor: "#ffe600", outline: 8, outlineColor: "#111111", shadow: 0 },
    background: { color: "#e11d48", dim: 0.1 },
  },
  {
    id: "newsprint", category: "Minimal", name: "Newsprint",
    style: { font: "serif", weight: 700, sizePct: 6.5, align: "left", maxWidth: 0.78, color: "#111111", highlightColor: "#b91c1c", shadow: 0, showNext: true },
    background: { color: "#e8e2d0", dim: 0 },
  },
  {
    id: "tiktok", category: "Social", name: "Caption",
    style: { font: "sans", weight: 900, uppercase: true, sizePct: 7.5, posY: 0.78, maxWidth: 0.9, color: "#ffffff", highlightColor: "#ffe600", outline: 5, outlineColor: "#000000", shadow: 0, showNext: false },
    background: { color: "#000000", dim: 0.3 },
  },
  {
    id: "story", category: "Social", name: "Story",
    style: { font: "sans", weight: 800, align: "left", sizePct: 5.8, posY: 0.84, maxWidth: 0.86, color: "#ffffff", highlightColor: "#7dd3fc", shadow: 14, showNext: false },
    background: { color: "#101010", dim: 0.4 },
  },
  {
    id: "karaokebar", category: "Retro", name: "Karaoke",
    style: { font: "sans", weight: 800, sizePct: 8, color: "#ffffff", highlightColor: "#3b82f6", outline: 3, outlineColor: "#000000", shadow: 0 },
    background: { color: "#0a0a23", dim: 0.1 },
  },
  {
    id: "horror", category: "Cinematic", name: "Horror",
    style: { font: "serif", weight: 700, sizePct: 7.5, color: "#d9d9d9", highlightColor: "#dc2626", shadow: 32, fade: 0.4 },
    background: { color: "#050505", dim: 0.1 },
  },
  {
    id: "terminal", category: "Retro", name: "Terminal",
    style: { font: "mono", weight: 600, align: "left", sizePct: 5.5, lineHeight: 1.45, color: "#9ef0b0", highlightColor: "#f0fff4", shadow: 0 },
    background: { color: "#001a0a", dim: 0.1 },
  },
  {
    id: "sunrise", category: "Minimal", name: "Sunrise",
    style: { font: "sans", weight: 800, sizePct: 7, color: "#3b1d0b", highlightColor: "#ea580c", shadow: 0 },
    background: { color: "#ffedd5", dim: 0 },
  },
  {
    id: "impact", category: "Bold", name: "Big impact",
    style: { font: "display", weight: 900, uppercase: true, sizePct: 12, maxWidth: 0.9, lineHeight: 1.05, color: "#ffffff", highlightColor: "#22c55e", shadow: 20 },
    background: { color: "#111827", dim: 0.1 },
  },
  {
    id: "mono-clean", category: "Minimal", name: "Clean mono",
    style: { font: "mono", weight: 400, sizePct: 5, color: "#e5e7eb", highlightColor: "#ffffff", highlight: "line", shadow: 0, showNext: true },
    background: { color: "#0f172a", dim: 0.1 },
  },
  {
    id: "rose-gold", category: "Glow", name: "Rose gold",
    style: { font: "serif", weight: 700, sizePct: 7.2, color: "#ffe4e6", highlightColor: "#fda4af", shadow: 28, fade: 0.25 },
    background: { color: "#2a0f1b", dim: 0.2 },
  },
  {
    id: "mint-glow", category: "Glow", name: "Mint glow",
    style: { font: "rounded", weight: 900, sizePct: 7.5, color: "#ecfdf5", highlightColor: "#34d399", shadow: 34 },
    background: { color: "#04201a", dim: 0.2 },
  },
];

export function isTemplate(v: unknown): v is Template {
  const t = v as Template;
  return (
    !!t &&
    typeof t.id === "string" &&
    typeof t.name === "string" &&
    typeof t.style === "object" &&
    t.style !== null &&
    typeof t.background?.color === "string" &&
    typeof t.background?.dim === "number"
  );
}
