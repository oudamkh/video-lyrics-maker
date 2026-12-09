import type { LyricLine } from "@/types/lyrics";
import type { BackgroundConfig, LyricStyle } from "@/types/style";
import { drawLyricLine } from "./text";

export interface BackgroundSource {
  el: CanvasImageSource;
  w: number;
  h: number;
}

export interface FrameInput {
  t: number;
  lines: LyricLine[];
  style: LyricStyle;
  background: BackgroundConfig;
  source: BackgroundSource | null;
  /**
   * A pre-drawn background (colour, image and darkening already composited at W×H). Saves redoing
   * the scale-and-dim every frame during export. Leave it out for a moving video background.
   */
  backgroundLayer?: CanvasImageSource | null;
}

interface Timed {
  text: string;
  start: number;
  end: number;
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  bg: BackgroundConfig,
  source: BackgroundSource | null,
) {
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, W, H);
  if (source && source.w > 0 && source.h > 0) {
    const scale = Math.max(W / source.w, H / source.h); // cover
    const dw = source.w * scale;
    const dh = source.h * scale;
    ctx.drawImage(source.el, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  if (bg.dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${bg.dim})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/** Draws the still parts of the background once. Returns null where there's no canvas to use. */
export function makeBackgroundLayer(
  W: number,
  H: number,
  bg: BackgroundConfig,
  source: BackgroundSource | null,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  drawBackground(ctx, W, H, bg, source);
  return c;
}

/** One deterministic frame: same input, same pixels. Export (Phase 5) reuses this. */
export function renderFrame(ctx: CanvasRenderingContext2D, W: number, H: number, f: FrameInput) {
  const { t, style } = f;
  if (f.backgroundLayer) ctx.drawImage(f.backgroundLayer, 0, 0, W, H);
  else drawBackground(ctx, W, H, f.background, f.source);

  const timed: Timed[] = [];
  for (const l of f.lines) {
    if (l.start !== null && l.end !== null) timed.push({ text: l.text, start: l.start, end: l.end });
  }

  let active: Timed | null = null;
  for (const l of timed) if (t >= l.start && t < l.end) active = l; // latest start wins on overlap

  const cy = style.posY * H;
  let activeH = 0;

  if (active) {
    const fade = style.fade;
    const alpha = fade > 0 ? Math.min(1, Math.max(0, Math.min(t - active.start, active.end - t) / fade)) : 1;
    activeH = drawLyricLine(ctx, W, H, active, t, style, { y: cy, anchor: "center", alpha, highlight: true });
  }

  if (style.showNext) {
    const from = active ? active.start : t;
    let next: Timed | null = null;
    for (const l of timed) {
      if (l.start > from && l !== active && (!next || l.start < next.start)) next = l;
    }
    if (next && (active || next.start - t < 3)) {
      const gap = (style.sizePct / 100) * Math.min(W, H) * 0.35;
      if (active) {
        drawLyricLine(ctx, W, H, next, t, style, { y: cy + activeH / 2 + gap, anchor: "top", alpha: 0.45, highlight: false });
      } else {
        drawLyricLine(ctx, W, H, next, t, style, { y: cy, anchor: "center", alpha: 0.45, highlight: false });
      }
    }
  }
}
