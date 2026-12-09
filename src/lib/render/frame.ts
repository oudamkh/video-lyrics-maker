import type { LyricLine } from "@/types/lyrics";
import type { BackgroundConfig, LyricStyle, WatermarkConfig } from "@/types/style";
import { FONTS } from "@/lib/fonts";
import { drawLyricLine } from "./text";

/** One track as the renderer sees it. Later layers draw on top. */
export interface Layer {
  lines: LyricLine[];
  style: LyricStyle;
}

export interface BackgroundSource {
  el: CanvasImageSource;
  w: number;
  h: number;
}

/** A watermark ready to draw: the settings plus an optional decoded logo. */
export interface WatermarkRender {
  config: WatermarkConfig;
  logo: { el: CanvasImageSource; w: number; h: number } | null;
}

export interface FrameInput {
  t: number;
  layers: Layer[];
  background: BackgroundConfig;
  source: BackgroundSource | null;
  /** the background (colour, image, darkening) already drawn once; skips redoing it every frame */
  bgCache?: CanvasImageSource | null;
  watermark?: WatermarkRender | null;
  /** total length, needed for an "outro" watermark */
  duration?: number;
  /** draw only the lyrics and watermark (used when averaging sub-frames over a separate background) */
  skipBackground?: boolean;
}

interface Timed {
  text: string;
  start: number;
  end: number;
  index: number;
}

// ---- background ---------------------------------------------------------------------------------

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

// ---- per-layer state: shared by drawing and by change detection ----------------------------------

export interface LayerState {
  active: Timed | null;
  next: Timed | null;
  /** fade multiplier for the active line, 0–1 */
  alpha: number;
}

export function layerState(layer: Layer, t: number): LayerState {
  const { style } = layer;
  const timed: Timed[] = [];
  layer.lines.forEach((l, index) => {
    if (l.start !== null && l.end !== null) timed.push({ text: l.text, start: l.start, end: l.end, index });
  });

  let active: Timed | null = null;
  for (const l of timed) if (t >= l.start && t < l.end) active = l; // latest start wins on overlap

  let alpha = 1;
  if (active && style.fade > 0) {
    alpha = Math.min(1, Math.max(0, Math.min(t - active.start, active.end - t) / style.fade));
  }

  let next: Timed | null = null;
  if (style.showNext) {
    const from = active ? active.start : t;
    for (const l of timed) {
      if (l.start > from && l !== active && (!next || l.start < next.start)) next = l;
    }
    if (next && !active && next.start - t >= 3) next = null;
  }
  return { active, next, alpha };
}

function drawLayer(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, layer: Layer) {
  const { style } = layer;
  const { active, next, alpha } = layerState(layer, t);
  const cy = style.posY * H;
  let activeH = 0;

  if (active) {
    activeH = drawLyricLine(ctx, W, H, active, t, style, { y: cy, anchor: "center", alpha, highlight: true });
  }
  if (next) {
    if (active) {
      const gap = (style.sizePct / 100) * Math.min(W, H) * 0.35;
      drawLyricLine(ctx, W, H, next, t, style, { y: cy + activeH / 2 + gap, anchor: "top", alpha: 0.45, highlight: false });
    } else {
      drawLyricLine(ctx, W, H, next, t, style, { y: cy, anchor: "center", alpha: 0.45, highlight: false });
    }
  }
}

/** The box a layer's lyrics occupy, in px. Used for dragging on the preview. */
export function layerBox(style: LyricStyle, W: number, H: number) {
  const unit = Math.min(W, H);
  const px = (style.sizePct / 100) * unit;
  const w = style.maxWidth * W;
  const h = px * style.lineHeight * 1.2;
  const cx = Math.min(Math.max((style.posX ?? 0.5) * W, w / 2), W - w / 2);
  return { x: cx - w / 2, y: style.posY * H - h / 2, w, h };
}

// ---- watermark ---------------------------------------------------------------------------------

const WM_FADE = 0.4;

/** 0 when hidden; otherwise the opacity to draw with, including fades at the edges of an intro / outro window. */
export function watermarkAlpha(cfg: WatermarkConfig, t: number, duration: number): number {
  if (!cfg.enabled || !cfg.text.trim()) return 0;
  if (cfg.when === "always") return cfg.opacity;
  const intro = cfg.when === "intro";
  const from = intro ? 0 : Math.max(0, duration - cfg.seconds);
  const to = intro ? cfg.seconds : duration;
  if (t < from || t > to) return 0;
  // fade only on the open edge: an intro fades out at its end, an outro fades in at its start
  const fade = intro ? (to - t) / WM_FADE : (t - from) / WM_FADE;
  return cfg.opacity * Math.min(1, Math.max(0, fade));
}

function drawWatermark(ctx: CanvasRenderingContext2D, W: number, H: number, wm: WatermarkRender, alpha: number) {
  const { config } = wm;
  const unit = Math.min(W, H);
  const px = (config.sizePct / 100) * unit;
  const margin = unit * 0.03;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${px}px ${FONTS.sans.stack}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const textW = ctx.measureText(config.text).width;
  const logoH = wm.logo ? px * 1.6 : 0;
  const logoW = wm.logo ? (wm.logo.w / wm.logo.h) * logoH : 0;
  const gap = wm.logo ? px * 0.5 : 0;
  const totalW = logoW + gap + textW;
  const totalH = Math.max(px, logoH);

  const pos = config.position;
  const x = pos.endsWith("left") ? margin : pos.endsWith("right") ? W - margin - totalW : (W - totalW) / 2;
  const y = pos.startsWith("top") ? margin + totalH / 2 : pos === "center" ? H / 2 : H - margin - totalH / 2;

  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = px * 0.35;
  if (wm.logo) ctx.drawImage(wm.logo.el, x, y - logoH / 2, logoW, logoH);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(config.text, x + logoW + gap, y);
  ctx.restore();
}

// ---- frame --------------------------------------------------------------------------------------

/** One deterministic frame: same input, same pixels. Preview, real-time export and the worker export all use it. */
export function renderFrame(ctx: CanvasRenderingContext2D, W: number, H: number, f: FrameInput) {
  if (!f.skipBackground) {
    if (f.bgCache) ctx.drawImage(f.bgCache, 0, 0, W, H);
    else drawBackground(ctx, W, H, f.background, f.source);
  }

  for (const layer of f.layers) drawLayer(ctx, W, H, f.t, layer);

  if (f.watermark) {
    const a = watermarkAlpha(f.watermark.config, f.t, f.duration ?? Infinity);
    if (a > 0) drawWatermark(ctx, W, H, f.watermark, a);
  }
}

/**
 * A string that changes exactly when the frame's pixels would. Frames with the same signature as the one
 * before can skip drawing: the canvas already shows them. (Word-by-word highlighting changes every frame
 * while a line is active; gaps, intros and "line" / "none" highlighting stay constant.)
 */
export function frameSignature(f: Pick<FrameInput, "t" | "layers" | "watermark" | "duration">, bgKey = ""): string {
  const q = (v: number) => Math.round(v * 100);
  const parts: string[] = [bgKey];
  for (const layer of f.layers) {
    const s = layerState(layer, f.t);
    const progress = s.active && layer.style.highlight === "word" ? Math.round(f.t * 1000) : 0;
    parts.push(`${s.active?.index ?? "-"}:${s.next?.index ?? "-"}:${q(s.alpha)}:${progress}`);
  }
  const wm = f.watermark ? watermarkAlpha(f.watermark.config, f.t, f.duration ?? Infinity) : 0;
  parts.push(`w${q(wm)}`);
  return parts.join("|");
}

/** Draw the static background once so each frame is a single image copy (no rescaling a 4K photo 60 times a second). */
export function buildBackgroundCache(
  make: (w: number, h: number) => OffscreenCanvas | HTMLCanvasElement,
  W: number,
  H: number,
  bg: BackgroundConfig,
  source: BackgroundSource | null,
) {
  const c = make(W, H);
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  drawBackground(ctx, W, H, bg, source);
  return c;
}

// ---- temporal supersampling ---------------------------------------------------------------------

/** Where inside the frame's exposure window each sub-frame is sampled. Centred on the frame time. */
export function subFrameTimes(t: number, frameDuration: number, shutter: number, samples: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < samples; k++) out.push(t + ((k + 0.5) / samples - 0.5) * shutter * frameDuration);
  return out;
}

export interface SuperSampling {
  samples: number;
  /** fraction of the frame interval the exposure covers: 0.5 is a 180° shutter, 1 is 360° */
  shutter: number;
  frameDuration: number;
  /** two scratch surfaces the size of the frame, reused between frames */
  accum: { canvas: CanvasImageSource; ctx: CanvasRenderingContext2D };
  sub: { canvas: CanvasImageSource; ctx: CanvasRenderingContext2D };
}

/**
 * Renders a frame as the average of several moments inside its exposure window, like a camera shutter.
 * Anything that moves (the highlight edge, fades) gets a soft sub-frame trail instead of stepping, which reads
 * as smoother at 24–30 fps. A frame where nothing moves is drawn once, normally. Deterministic: the sub-frame
 * times depend only on the frame time. The background is drawn once and the lyrics are averaged over it.
 */
export function renderFrameSupersampled(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  f: FrameInput,
  ss: SuperSampling,
  bgKey = "",
): boolean {
  const times = subFrameTimes(f.t, ss.frameDuration, ss.shutter, ss.samples);
  const first = frameSignature({ ...f, t: times[0] }, bgKey);
  if (ss.samples <= 1 || times.every((t) => frameSignature({ ...f, t }, bgKey) === first)) {
    renderFrame(ctx, W, H, f);
    return false;
  }

  if (f.bgCache) ctx.drawImage(f.bgCache, 0, 0, W, H);
  else drawBackground(ctx, W, H, f.background, f.source);

  const { accum, sub } = ss;
  accum.ctx.globalCompositeOperation = "source-over";
  accum.ctx.globalAlpha = 1;
  accum.ctx.clearRect(0, 0, W, H);
  for (const t of times) {
    sub.ctx.clearRect(0, 0, W, H);
    renderFrame(sub.ctx, W, H, { ...f, t, skipBackground: true });
    // adding premultiplied pixels at 1/n each gives their mean, alpha included
    accum.ctx.globalCompositeOperation = "lighter";
    accum.ctx.globalAlpha = 1 / times.length;
    accum.ctx.drawImage(sub.canvas, 0, 0);
  }
  accum.ctx.globalCompositeOperation = "source-over";
  accum.ctx.globalAlpha = 1;
  ctx.drawImage(accum.canvas, 0, 0);
  return true;
}
