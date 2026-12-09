export type FontKey = "khmer" | "sans" | "serif" | "display" | "rounded" | "mono" | "script";
export type HighlightMode = "none" | "line" | "word";
export type TextAlign = "left" | "center" | "right";
export type AspectKey = "16:9" | "9:16" | "1:1";

export interface LyricStyle {
  font: FontKey;
  /** font size as a percentage of the canvas's shorter side */
  sizePct: number;
  weight: number;
  color: string;
  highlightColor: string;
  highlight: HighlightMode;
  /** 0–10; outline width = size × outline / 50 */
  outline: number;
  outlineColor: string;
  /** shadow blur, in px at a 720px canvas */
  shadow: number;
  align: TextAlign;
  /** horizontal centre of the lyric block, 0–1 of canvas width (kept inside the frame) */
  posX: number;
  /** vertical centre of the lyric block, 0–1 of canvas height */
  posY: number;
  /** text area width, 0–1 of canvas width */
  maxWidth: number;
  lineHeight: number;
  uppercase: boolean;
  showNext: boolean;
  /** fade in/out, seconds */
  fade: number;
}

export interface BackgroundConfig {
  kind: "color" | "image" | "video";
  color: string;
  /** black overlay, 0–0.9 */
  dim: number;
  url: string | null;
  fileName: string | null;
  file: File | null;
}

export type WatermarkPosition =
  | "top-left" | "top-right" | "bottom-left" | "bottom-right" | "bottom-center" | "center";

/** A license / credit mark drawn over every exported frame. */
export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  position: WatermarkPosition;
  /** 0.1–1 */
  opacity: number;
  /** text height as a percentage of the shorter side */
  sizePct: number;
  /** show throughout, only at the start, or only at the end */
  when: "always" | "intro" | "outro";
  /** length of the intro / outro window */
  seconds: number;
  /** also draw this watermark on the live preview */
  showInPreview: boolean;
}
