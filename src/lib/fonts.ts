import type { FontKey } from "@/types/style";

/** System font stacks: canvas can't use a font until it's loaded, so these work instantly. */
export const FONTS: Record<FontKey, { label: string; stack: string }> = {
  khmer: { label: "Khmer", stack: '"Noto Sans Khmer", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  sans: { label: "Sans", stack: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  serif: { label: "Serif", stack: 'Georgia, "Times New Roman", serif' },
  display: { label: "Impact", stack: 'Impact, "Arial Narrow Bold", "Arial Black", sans-serif' },
  rounded: { label: "Rounded", stack: '"Trebuchet MS", "Segoe UI", sans-serif' },
  mono: { label: "Typewriter", stack: '"Courier New", Courier, monospace' },
  script: { label: "Script", stack: '"Brush Script MT", "Segoe Script", cursive' },
};
