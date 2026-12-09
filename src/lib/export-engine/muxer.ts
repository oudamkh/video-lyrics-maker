import { BufferTarget, Mp4OutputFormat, Output, StreamTarget, WebMOutputFormat, type StreamTargetChunk } from "mediabunny";
import type { ContainerFormat } from "@/lib/export/formats";

interface SyncAccess {
  write(data: Uint8Array, opts: { at: number }): number;
  truncate(size: number): void;
  flush(): void;
  close(): void;
}

export interface MuxerOutput {
  output: Output;
  /** true when the file is being written to OPFS (on disk) rather than held in memory */
  usedOpfs: boolean;
  /** after `output.finalize()`: the finished file */
  collect(): Promise<{ file: Blob; opfsName: string | null }>;
  /** throw away a partial file */
  discard(): Promise<void>;
}

/**
 * Stage 6 of the pipeline: the MP4 (or WebM) container. Samples are written as they arrive, straight to a
 * file in the browser's private storage, so a long video never has to fit in memory.
 */
export async function createMuxer(format: ContainerFormat, name: string): Promise<MuxerOutput> {
  const outFormat = format === "mp4" ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat();
  const mime = format === "mp4" ? "video/mp4" : "video/webm";

  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("exports", { create: true });
    const handle = await dir.getFileHandle(name, { create: true });
    const access = await (handle as unknown as { createSyncAccessHandle(): Promise<SyncAccess> }).createSyncAccessHandle();
    access.truncate(0);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try {
        access.flush();
        access.close();
      } catch {
        /* ignore */
      }
    };
    const writable = new WritableStream<StreamTargetChunk>({
      write: (chunk) => void access.write(chunk.data, { at: chunk.position }),
      close,
      abort: close,
    });
    const output = new Output({ format: outFormat, target: new StreamTarget(writable, { chunked: true, chunkSize: 4 * 1024 * 1024 }) });
    return {
      output,
      usedOpfs: true,
      async collect() {
        close();
        return { file: await handle.getFile(), opfsName: name };
      },
      async discard() {
        close();
        try {
          await dir.removeEntry(name);
        } catch {
          /* ignore */
        }
      },
    };
  } catch {
    // no private file system here: fall back to memory
    const target = new BufferTarget();
    return {
      output: new Output({ format: outFormat, target }),
      usedOpfs: false,
      collect: async () => ({ file: new Blob([target.buffer as ArrayBuffer], { type: mime }), opfsName: null }),
      discard: async () => {},
    };
  }
}
