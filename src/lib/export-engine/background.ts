import { ALL_FORMATS, BlobSource, CanvasSink, Input, type WrappedCanvas } from "mediabunny";
import type { BackgroundSource } from "@/lib/render/frame";
import type { VideoBackground } from "./frame-renderer";

/** Decode a background photo at the size it will be drawn, so a 24-megapixel image never sits in memory whole. */
export async function decodeImage(blob: Blob, W: number, H: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  const scale = Math.max(W / full.width, H / full.height);
  if (scale >= 1) return full; // already smaller than the frame: keep as is
  const resized = await createImageBitmap(full, {
    resizeWidth: Math.max(W, Math.round(full.width * scale)),
    resizeHeight: Math.max(H, Math.round(full.height * scale)),
    resizeQuality: "high",
  });
  full.close();
  return resized;
}

/**
 * Reads a background video in order, looping when it ends. Playing forward lets the decoder work through each
 * packet once (and decode a few frames ahead), instead of seeking for every output frame.
 */
class VideoLooper {
  private it: AsyncGenerator<WrappedCanvas, void, unknown> | null = null;
  private cur: WrappedCanvas | null = null;
  private nxt: WrappedCanvas | null = null;
  private last = Infinity;
  constructor(private sink: CanvasSink) {}

  private async restart() {
    await this.it?.return(undefined);
    this.it = this.sink.canvases(0);
    this.cur = null;
    this.nxt = (await this.it.next()).value ?? null;
  }

  /** The frame showing `ts` seconds into the clip. Timestamps may only go backwards to loop (or to re-check a frame). */
  async at(ts: number): Promise<WrappedCanvas | null> {
    if (!this.it || ts < this.last) await this.restart();
    this.last = ts;
    while (this.nxt && this.nxt.timestamp <= ts) {
      this.cur = this.nxt;
      this.nxt = (await this.it!.next()).value ?? null;
    }
    return this.cur ?? this.nxt;
  }

  async close() {
    await this.it?.return(undefined);
  }
}

export interface LoadedBackground {
  still: BackgroundSource | null;
  video: VideoBackground | null;
  close(): Promise<void>;
}

export async function loadBackground(kind: "color" | "image" | "video", blob: Blob | null, W: number, H: number): Promise<LoadedBackground> {
  if (!blob || kind === "color") return { still: null, video: null, close: async () => {} };

  if (kind === "image") {
    const bitmap = await decodeImage(blob, W, H);
    return { still: { el: bitmap, w: bitmap.width, h: bitmap.height }, video: null, close: async () => bitmap.close() };
  }

  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) return { still: null, video: null, close: async () => input.dispose() };
  const looper = new VideoLooper(new CanvasSink(track, { width: W, height: H, fit: "cover" }));
  const duration = (await track.computeDuration()) || 0;
  return {
    still: null,
    video: {
      duration,
      at: async (ts) => {
        const w = await looper.at(ts);
        return w ? { canvas: w.canvas as CanvasImageSource, key: String(w.timestamp) } : null;
      },
    },
    close: async () => {
      await looper.close();
      input.dispose();
    },
  };
}
