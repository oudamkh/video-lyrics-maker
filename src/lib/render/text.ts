import type { LyricLine } from "@/types/lyrics";
import type { LyricStyle } from "@/types/style";
import { FONTS } from "@/lib/fonts";

export interface Token {
  text: string;
  space: boolean;
  punct: boolean;
  width: number;
  start: number;
  end: number;
}
export interface Row {
  tokens: Token[];
  width: number;
}

let segmenter: Intl.Segmenter | null | undefined;

/** Word-aware split. Intl.Segmenter also handles languages written without spaces. */
function tokenize(text: string): Pick<Token, "text" | "space" | "punct">[] {
  if (segmenter === undefined) {
    segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new Intl.Segmenter(undefined, { granularity: "word" })
      : null;
  }
  const parts = segmenter
    ? Array.from(segmenter.segment(text), (s) => s.segment)
    : (text.match(/\s+|\S+/g) ?? []);
  return parts.map((p) => ({
    text: p,
    space: /^\s+$/.test(p),
    punct: /^[\p{P}\p{S}]+$/u.test(p),
  }));
}

/** Spreads the line's duration over its words by length (no per-word timestamps yet). */
function timeTokens(tokens: Token[], start: number, end: number) {
  const weight = (t: Token) => Math.max(1, Array.from(t.text).length);
  const total = tokens.filter((t) => !t.space).reduce((a, t) => a + weight(t), 0) || 1;
  const span = Math.max(0.05, (end - start) * 0.9);
  let acc = 0;
  for (const t of tokens) {
    t.start = start + (acc / total) * span;
    if (!t.space) acc += weight(t);
    t.end = start + (acc / total) * span;
  }
}

function computeLayout(ctx: CanvasRenderingContext2D, text: string, maxW: number): Row[] {
  const tokens: Token[] = tokenize(text).map((t) => ({
    ...t,
    width: ctx.measureText(t.text).width,
    start: 0,
    end: 0,
  }));
  return wrap(tokens, maxW);
}

// Measuring and wrapping text is the costly part of drawing a lyric, and it gives the same answer
// every frame for the same font, width and text. Cache it (small LRU). Token timings are written
// fresh just before each draw, so sharing a layout between two lines with equal text is safe.
const CACHE_MAX = 96;
const layoutCache = new Map<string, Row[]>();

export function layoutCached(ctx: CanvasRenderingContext2D, text: string, maxW: number): Row[] {
  const key = `${ctx.font}\u0000${Math.round(maxW * 100)}\u0000${text}`;
  const hit = layoutCache.get(key);
  if (hit) {
    layoutCache.delete(key); // refresh recency
    layoutCache.set(key, hit);
    return hit;
  }
  const rows = computeLayout(ctx, text, maxW);
  layoutCache.set(key, rows);
  if (layoutCache.size > CACHE_MAX) layoutCache.delete(layoutCache.keys().next().value as string);
  return rows;
}

export const clearLayoutCache = () => layoutCache.clear();
export const layoutCacheSize = () => layoutCache.size;

// A web font finishing loading changes text widths, so drop what was measured with the fallback.
if (typeof document !== "undefined" && document.fonts?.addEventListener) {
  document.fonts.addEventListener("loadingdone", clearLayoutCache);
}

function wrap(tokens: Token[], maxW: number): Row[] {
  const rows: Row[] = [];
  let cur: Token[] = [];
  let curW = 0;
  const flush = () => {
    while (cur.length && cur[cur.length - 1].space) curW -= (cur.pop() as Token).width;
    if (cur.length) rows.push({ tokens: cur, width: curW });
    cur = [];
    curW = 0;
  };
  for (const tok of tokens) {
    if (tok.space && cur.length === 0) continue;
    const overflow = curW + tok.width > maxW && cur.some((t) => !t.space);
    if (overflow && !tok.space && !tok.punct) flush();
    cur.push(tok);
    curW += tok.width;
  }
  flush();
  return rows;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface DrawOpts {
  /** vertical position (px). Centre of the block, or its top edge when anchor is "top". */
  y: number;
  anchor: "center" | "top";
  alpha: number;
  /** apply the highlight / karaoke fill */
  highlight: boolean;
}

/** Draws one lyric line (wrapped). Returns the block's height in px. */
export function drawLyricLine(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  line: { text: string; start: number; end: number },
  t: number,
  style: LyricStyle,
  o: DrawOpts,
): number {
  const unit = Math.min(W, H);
  const px = (style.sizePct / 100) * unit;
  ctx.font = `${style.weight} ${px}px ${FONTS[style.font].stack}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  const text = style.uppercase ? line.text.toUpperCase() : line.text;
  const maxW = W * style.maxWidth;
  const rows = layoutCached(ctx, text, maxW);
  const lh = px * style.lineHeight;
  const blockH = rows.length * lh;
  if (rows.length === 0) return 0;

  const top = o.anchor === "center" ? o.y - blockH / 2 : o.y;
  const areaLeft = (W - maxW) / 2;
  const strokeW = (px * style.outline) / 50;
  const shadowBlur = (style.shadow / 720) * unit;

  ctx.save();
  ctx.globalAlpha = o.alpha;

  // Timings run across the whole line, not per row.
  const all = rows.flatMap((r) => r.tokens);
  timeTokens(all, line.start, line.end);

  rows.forEach((row, ri) => {
    const cy = top + lh * ri + lh / 2;
    let x =
      style.align === "left"
        ? areaLeft
        : style.align === "right"
          ? areaLeft + maxW - row.width
          : areaLeft + (maxW - row.width) / 2;

    for (const tok of row.tokens) {
      if (!tok.space) {
        // base pass (outline, shadow, fill)
        if (shadowBlur > 0) {
          ctx.shadowColor = "rgba(0,0,0,0.65)";
          ctx.shadowBlur = shadowBlur;
          ctx.shadowOffsetY = shadowBlur * 0.2;
        }
        if (strokeW > 0) {
          ctx.lineWidth = strokeW;
          ctx.strokeStyle = style.outlineColor;
          ctx.strokeText(tok.text, x, cy);
          ctx.shadowColor = "transparent";
        }
        ctx.fillStyle = style.color;
        ctx.fillText(tok.text, x, cy);
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // highlight pass
        if (o.highlight && style.highlight !== "none") {
          const p = style.highlight === "line" ? 1 : clamp01((t - tok.start) / Math.max(0.001, tok.end - tok.start));
          if (p > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x - 1, cy - lh / 2, tok.width * p + 2, lh);
            ctx.clip();
            ctx.fillStyle = style.highlightColor;
            ctx.fillText(tok.text, x, cy);
            ctx.restore();
          }
        }
      }
      x += tok.width;
    }
  });

  ctx.restore();
  return blockH;
}
