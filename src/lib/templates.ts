import type { LyricStyle } from "@/types/style";

export interface Template {
  id: string;
  name: string;
  style: Partial<LyricStyle>;
  background: { color: string; dim: number };
}

/** Each template is a delta over DEFAULT_STYLE. */
export const BUILTIN_TEMPLATES: Template[] = [
  {
    id: "khmer",
    name: "Khmer",
    style: {
      font: "khmer",
      weight: 900,
      sizePct: 7.5,
      color: "#e9d5ff",
      highlightColor: "#22d3ee",
      shadow: 18
    },
    background: { color: "#3b0f2e", dim: 0.2 },
  },
  {
    id: "khmerb",
    name: "Khmer Bottom",
    style: {
      font: "khmer",
      weight: 900,
      sizePct: 7.5,
      posY: 0.74,
      color: "#e9d5ff",
      highlightColor: "#22d3ee",
      shadow: 18
    },
    background: { color: "#3b0f2e", dim: 0.2 },
  },
  { id: "classic", name: "Classic", style: {}, background: { color: "#14131a", dim: 0.35 } },
  {
    id: "neon",
    name: "Neon night",
    style: { font: "rounded", weight: 900, sizePct: 7.5, color: "#e9d5ff", highlightColor: "#22d3ee", shadow: 32 },
    background: { color: "#0b0620", dim: 0.2 },
  },
  {
    id: "sunset",
    name: "Sunset",
    style: { weight: 900, sizePct: 7.5, color: "#fff7ed", highlightColor: "#fb7185", shadow: 18 },
    background: { color: "#3b0f2e", dim: 0.2 },
  },
  {
    id: "paper",
    name: "Paper",
    style: { font: "serif", weight: 600, sizePct: 6.5, color: "#1f1b16", highlightColor: "#b4232a", shadow: 0 },
    background: { color: "#f5efe3", dim: 0 },
  },
  {
    id: "arcade",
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
    name: "Handwritten",
    style: { font: "script", weight: 400, sizePct: 10, lineHeight: 1.2, color: "#fffbeb", highlightColor: "#fda4af", shadow: 12 },
    background: { color: "#1e293b", dim: 0.25 },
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
