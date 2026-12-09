import {
  buildBackgroundCache,
  frameSignature,
  renderFrame,
  renderFrameSupersampled,
  subFrameTimes,
  type BackgroundSource,
  type FrameInput,
  type Layer,
  type SuperSampling,
  type WatermarkRender,
} from "@/lib/render/frame";
import type { BackgroundConfig, WatermarkConfig } from "@/types/style";
import type { FrameGrid } from "./timeline";

/** A drawing surface. OffscreenCanvas in the worker; any compatible canvas in tests. */
export interface Surface {
  canvas: CanvasImageSource & { width: number; height: number };
  ctx: CanvasRenderingContext2D;
}
export type SurfaceFactory = (w: number, h: number) => Surface;

/** A background that changes over time (a looping video): the picture at a moment in the clip. */
export interface VideoBackground {
  at(clipSeconds: number): Promise<{ canvas: CanvasImageSource; key: string } | null>;
  /** length of the clip, in seconds */
  duration: number;
}

export interface RendererInput {
  width: number;
  height: number;
  layers: Layer[];
  background: Pick<BackgroundConfig, "kind" | "color" | "dim">;
  /** a still background, already decoded at the size it will be drawn */
  still: BackgroundSource | null;
  video: VideoBackground | null;
  watermark: WatermarkConfig | null;
  logo: WatermarkRender["logo"];
  smoothingSamples: number;
  /** fraction of the frame interval each exposure covers */
  shutter?: number;
}

/**
 * Stage 2 of the pipeline: frame number in, pixels out.
 *
 * Frame i is a pure function of (timeline, i): the time comes from the grid, never from a clock, and the
 * result doesn't depend on which frames were drawn before it, in what order, or how many times. The only
 * state kept between frames is a cache that lets an unchanged frame skip drawing.
 */
export class FrameRenderer {
  readonly surface: Surface;
  private bgConfig: BackgroundConfig;
  private bgCache: CanvasImageSource | null = null;
  private ss: SuperSampling | null = null;
  private prevSig: string | null = null;
  rendered = 0;
  reused = 0;

  constructor(
    private input: RendererInput,
    private grid: FrameGrid,
    private duration: number,
    private make: SurfaceFactory,
  ) {
    this.surface = make(input.width, input.height);
    this.bgConfig = { ...input.background, url: null, fileName: null, file: null };
    if (!input.video) this.bgCache = buildBackgroundCache((w, h) => make(w, h).canvas as unknown as OffscreenCanvas, input.width, input.height, this.bgConfig, input.still);
    if (input.smoothingSamples > 1) {
      this.ss = {
        samples: input.smoothingSamples,
        shutter: input.shutter ?? 0.5,
        frameDuration: grid.den / grid.num,
        accum: make(input.width, input.height),
        sub: make(input.width, input.height),
      };
    }
  }

  private async frameInput(i: number): Promise<{ frame: FrameInput; bgKey: string }> {
    const t = this.grid.time(i);
    let source = this.input.still;
    let bgKey = "";
    if (this.input.video) {
      const clip = this.input.video.duration > 0 ? t % this.input.video.duration : 0;
      const got = await this.input.video.at(clip);
      source = got ? { el: got.canvas, w: this.input.width, h: this.input.height } : null;
      bgKey = got?.key ?? "";
    }
    const watermark = this.input.watermark?.enabled && this.input.watermark.text.trim() ? { config: this.input.watermark, logo: this.input.logo } : null;
    return {
      frame: { t, layers: this.input.layers, background: this.bgConfig, source, bgCache: this.bgCache, watermark, duration: this.duration },
      bgKey,
    };
  }

  /** Everything that decides this frame's pixels, summed up. Equal signatures mean equal pictures. */
  private signature(frame: FrameInput, bgKey: string): string {
    const times = this.ss ? subFrameTimes(frame.t, this.ss.frameDuration, this.ss.shutter, this.ss.samples) : [frame.t];
    return times.map((t) => frameSignature({ ...frame, t }, bgKey)).join("#");
  }

  /** Draw frame i onto `surface`, unless it is identical to the frame already there. Returns whether it drew. */
  async render(i: number): Promise<boolean> {
    const { frame, bgKey } = await this.frameInput(i);
    const sig = this.signature(frame, bgKey);
    if (sig === this.prevSig) {
      this.reused++;
      return false;
    }
    this.draw(frame, bgKey);
    this.prevSig = sig;
    this.rendered++;
    return true;
  }

  /** Draw frame i regardless of what was drawn before (used to check output against the renderer). */
  async renderFresh(i: number, into: Surface = this.surface): Promise<Surface> {
    const { frame, bgKey } = await this.frameInput(i);
    this.draw(frame, bgKey, into.ctx);
    if (into === this.surface) this.prevSig = null;
    return into;
  }

  private draw(frame: FrameInput, bgKey: string, ctx = this.surface.ctx) {
    const { width: W, height: H } = this.input;
    if (this.ss) renderFrameSupersampled(ctx, W, H, frame, this.ss, bgKey);
    else renderFrame(ctx, W, H, frame);
  }

  /** A second surface of the same size, for comparisons. */
  scratch(): Surface {
    return this.make(this.input.width, this.input.height);
  }
}
