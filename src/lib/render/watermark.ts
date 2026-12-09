export type WatermarkPosition = "bottom-right" | "bottom-left" | "bottom-center" | "top-right" | "top-left";

export interface WatermarkSpec {
  text: string;
  position: WatermarkPosition;
  /** 0–1 */
  opacity: number;
  /** text size as a percentage of the canvas's shorter side */
  sizePct: number;
}

export const DEFAULT_WATERMARK: WatermarkSpec = {
  text: "Made with Lyrics Video Studio",
  position: "bottom-right",
  opacity: 0.75,
  sizePct: 2.4,
};

export const WATERMARK_POSITIONS: { value: WatermarkPosition; label: string }[] = [
  { value: "bottom-right", label: "Bottom right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom centre" },
  { value: "top-right", label: "Top right" },
  { value: "top-left", label: "Top left" },
];

/** Unlicensed exports always carry the standard mark. A licence unlocks removing or changing it. */
export function resolveWatermark(requested: WatermarkSpec | null, licensed: boolean): WatermarkSpec | null {
  return licensed ? requested : DEFAULT_WATERMARK;
}

export function watermarkAnchor(
  W: number,
  H: number,
  position: WatermarkPosition,
  margin: number,
): { x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline } {
  const bottom = position.startsWith("bottom");
  const y = bottom ? H - margin : margin;
  const baseline: CanvasTextBaseline = bottom ? "bottom" : "top";
  if (position.endsWith("right")) return { x: W - margin, y, align: "right", baseline };
  if (position.endsWith("left")) return { x: margin, y, align: "left", baseline };
  return { x: W / 2, y, align: "center", baseline };
}

/** Does the measuring once, then returns a cheap function to stamp every frame. */
export function prepareWatermark(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  spec: WatermarkSpec,
): () => void {
  const unit = Math.min(W, H);
  const px = Math.max(10, Math.round((spec.sizePct / 100) * unit));
  const font = `600 ${px}px system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
  const a = watermarkAnchor(W, H, spec.position, unit * 0.035);
  const text = Array.from(spec.text).slice(0, 80).join("");
  const alpha = Math.min(1, Math.max(0, spec.opacity));

  return () => {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = a.align;
    ctx.textBaseline = a.baseline;
    ctx.globalAlpha = alpha;
    ctx.lineJoin = "round";
    ctx.lineWidth = px * 0.18;
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.strokeText(text, a.x, a.y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, a.x, a.y);
    ctx.restore();
  };
}
