import type { LyricLine } from "@/types/lyrics";
import type { LyricStyle } from "@/types/style";
import { FONTS } from "@/lib/fonts";

export interface Token {
  text: string;
  space: boolean;
  punct: boolean;
  width: number;
}
interface Row {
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

function layout(ctx: CanvasRenderingContext2D, text: string, maxW: number): Row[] {
  const tokens: Token[] = tokenize(text).map((t) => ({
    ...t,
    width: ctx.measureText(t.text).width,
  }));
  return wrap(tokens, maxW);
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

/** How far the sweep has travelled, 0–1: steady from the line's start, finished a little before it ends. */
export function sweepProgress(t: number, start: number, end: number): number {
  return clamp01((t - start) / Math.max(0.05, (end - start) * 0.9));
}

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
  const rows = layout(ctx, text, maxW);
  const lh = px * style.lineHeight;
  const blockH = rows.length * lh;
  if (rows.length === 0) return 0;

  const top = o.anchor === "center" ? o.y - blockH / 2 : o.y;
  // centred on posX, but never allowed to leave the frame
  const areaLeft = Math.min(Math.max((style.posX ?? 0.5) * W - maxW / 2, 0), W - maxW);
  const strokeW = (px * style.outline) / 50;
  const shadowBlur = (style.shadow / 720) * unit;

  ctx.save();
  ctx.globalAlpha = o.alpha;

  // Where each row starts, so the highlight pass can find it again.
  const rowX = rows.map((row) =>
    style.align === "left" ? areaLeft : style.align === "right" ? areaLeft + maxW - row.width : areaLeft + (maxW - row.width) / 2,
  );

  // Pass 1: every glyph in the base colour (outline and shadow included).
  rows.forEach((row, ri) => {
    const cy = top + lh * ri + lh / 2;
    let x = rowX[ri];
    for (const tok of row.tokens) {
      if (!tok.space) {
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
      }
      x += tok.width;
    }
  });

  // Pass 2: the highlight, revealed by a clip edge that travels at a constant speed in pixels across the
  // whole line (row after row). Timing every word separately made the edge jump across each gap and
  // change speed word to word, which is what read as juddery in motion.
  if (o.highlight && style.highlight !== "none") {
    const total = rows.reduce((n, r) => n + r.width, 0);
    let remaining = (style.highlight === "line" ? 1 : sweepProgress(t, line.start, line.end)) * total;
    rows.forEach((row, ri) => {
      const filled = Math.min(row.width, Math.max(0, remaining));
      remaining -= row.width;
      if (filled <= 0) return;
      const cy = top + lh * ri + lh / 2;
      ctx.save();
      ctx.beginPath();
      // the clip's fractional right edge is antialiased, so the edge moves in sub-pixel steps
      ctx.rect(rowX[ri] - 2, cy - lh / 2, filled + 2 + (filled >= row.width ? 2 : 0), lh);
      ctx.clip();
      ctx.fillStyle = style.highlightColor;
      let x = rowX[ri];
      for (const tok of row.tokens) {
        if (!tok.space) ctx.fillText(tok.text, x, cy);
        x += tok.width;
      }
      ctx.restore();
    });
  }

  ctx.restore();
  return blockH;
}
