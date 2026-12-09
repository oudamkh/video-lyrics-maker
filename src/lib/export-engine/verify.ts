import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { FrameRenderer } from "./frame-renderer";
import type { Verification } from "./protocol";
import type { FrameGrid } from "./timeline";

/** Peak signal-to-noise ratio between two RGBA buffers, in dB (higher = closer). Identical images give 100. */
export function psnr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 4) {
    const dr = a[i] - b[i];
    const dg = a[i + 1] - b[i + 1];
    const db = a[i + 2] - b[i + 2];
    sum += dr * dr + dg * dg + db * db;
  }
  const mse = sum / ((n / 4) * 3);
  return mse === 0 ? 100 : Math.min(100, 10 * Math.log10((255 * 255) / mse));
}

/** A lossy encode of text on a flat colour should still land well above this. */
export const MIN_PSNR_DB = 26;
/** Below this the frame really is different from its neighbour, so "closest match" tells us something. */
const DISTINCT_DB = 60;

/**
 * Decode a few frames back out of the finished file and compare them with what the renderer produces for the
 * same frame numbers. Passing means the file shows frame i at timestamp i (not i-1 or i+1), which is the
 * deterministic-timing guarantee checked end to end, through the real encoder and muxer on this machine.
 */
export async function verifyOutput(file: Blob, renderer: FrameRenderer, grid: FrameGrid, indexes: number[]): Promise<Verification> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) return { checked: 0, ok: false, frameAccurate: false, minPsnr: 0, avDriftMs: null, note: "The file has no video track." };
    const w = renderer.surface.canvas.width;
    const h = renderer.surface.canvas.height;
    const sink = new CanvasSink(vt, { width: w, height: h, fit: "fill" });
    const ref = renderer.scratch();
    const pixels = async (i: number) => {
      await renderer.renderFresh(Math.min(Math.max(i, 0), grid.frameCount - 1), ref);
      return ref.ctx.getImageData(0, 0, w, h).data;
    };

    let minPsnr = 100;
    let accurate = true;
    for (const i of indexes) {
      // ask for a moment a quarter of the way into frame i, so rounding in the file can't land us on a neighbour
      const at = (grid.startUs(i) + grid.durationUs(i) * 0.25) / 1e6;
      const got = await sink.getCanvas(at);
      if (!got) return { checked: 0, ok: false, frameAccurate: false, minPsnr: 0, avDriftMs: null, note: `No frame at ${at.toFixed(3)} s.` };
      const ctx = (got.canvas as OffscreenCanvas).getContext("2d") as unknown as CanvasRenderingContext2D;
      const decoded = ctx.getImageData(0, 0, w, h).data;

      const own = await pixels(i);
      const mine = psnr(decoded, own);
      minPsnr = Math.min(minPsnr, mine);

      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= grid.frameCount) continue;
        const other = await pixels(j);
        if (psnr(own, other) >= DISTINCT_DB) continue; // identical neighbour: nothing to tell apart
        if (psnr(decoded, other) > mine + 0.05) accurate = false; // matches the wrong frame better
      }
    }

    let avDriftMs: number | null = null;
    const at = await input.getPrimaryAudioTrack();
    if (at) avDriftMs = ((await at.computeDuration()) - (await vt.computeDuration())) * 1000;

    return { checked: indexes.length, ok: minPsnr >= MIN_PSNR_DB && accurate, frameAccurate: accurate, minPsnr, avDriftMs };
  } finally {
    input.dispose();
  }
}
