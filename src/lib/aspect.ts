import type { AspectKey } from "@/types/style";

export const ASPECTS: Record<AspectKey, { w: number; h: number; label: string }> = {
  "16:9": { w: 1280, h: 720, label: "Landscape 16:9" },
  "9:16": { w: 720, h: 1280, label: "Portrait 9:16" },
  "1:1": { w: 1080, h: 1080, label: "Square 1:1" },
};
