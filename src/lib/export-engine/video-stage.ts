import { EncodedPacket } from "mediabunny";
import { EngineError } from "./protocol";
import type { FrameGrid } from "./timeline";
import type { VideoPlan } from "./codecs";

type PacketSink = (packet: EncodedPacket, meta?: EncodedVideoChunkMetadata) => Promise<void>;

/** Frames queued inside the encoder before we wait for it. Keeps memory flat however long the video is. */
const MAX_QUEUE = 8;

/**
 * Stage 4 of the pipeline: canvas in, encoded video out, through a WebCodecs VideoEncoder.
 *
 * Every frame goes in with its exact timestamp from the grid, in order, and keyframes fall on fixed frame
 * numbers (every `gop` frames), so the structure of the stream doesn't depend on timing or machine load.
 */
export class VideoStage {
  private encoder: VideoEncoder;
  private chain: Promise<void> = Promise.resolve();
  private failure: Error | null = null;
  framesIn = 0;
  packetsOut = 0;

  constructor(
    private plan: VideoPlan,
    private grid: FrameGrid,
    private gop: number,
    private sink: PacketSink,
  ) {
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        // hand packets to the muxer strictly in the order they come out
        this.chain = this.chain
          .then(() => {
            this.packetsOut++;
            return this.sink(EncodedPacket.fromEncodedChunk(chunk), meta);
          })
          .catch((e) => {
            this.failure ??= e instanceof Error ? e : new Error(String(e));
          });
      },
      error: (e) => {
        this.failure ??= e;
      },
    });
    this.encoder.configure(plan.config);
  }

  private check() {
    if (this.failure) throw new EngineError("failed", `The video encoder stopped: ${this.failure.message}`);
  }

  async encode(i: number, canvas: CanvasImageSource) {
    this.check();
    while (this.encoder.encodeQueueSize > MAX_QUEUE) {
      await new Promise<void>((r) => this.encoder.addEventListener("dequeue", () => r(), { once: true }));
      this.check();
    }
    const frame = new VideoFrame(canvas as unknown as OffscreenCanvas, {
      timestamp: this.grid.startUs(i),
      duration: this.grid.durationUs(i),
    });
    try {
      this.encoder.encode(frame, { keyFrame: i % this.gop === 0 });
    } finally {
      frame.close();
    }
    this.framesIn++;
  }

  async finish() {
    await this.encoder.flush();
    await this.chain;
    this.check();
    if (this.packetsOut !== this.framesIn) {
      throw new EngineError("failed", `The encoder returned ${this.packetsOut} packets for ${this.framesIn} frames.`);
    }
    this.encoder.close();
  }

  abort() {
    try {
      this.encoder.close();
    } catch {
      /* already closed */
    }
  }
}
