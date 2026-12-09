import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { AspectKey } from "@/types/style";
import type { ExportJob } from "./exporter";

/**
 * Freezes the project as it is now, so edits made while the export waits or runs don't leak into
 * it. Files are immutable and shared by reference; the line list and style are copied.
 */
export function snapshotJob(aspect: AspectKey): ExportJob | null {
  const { audioFile, lines } = useProjectStore.getState();
  if (!audioFile) return null;
  const { style, background } = useStyleStore.getState();
  return {
    audio: audioFile,
    lines: lines.map((l) => ({ ...l })),
    style: { ...style },
    // the exporter makes its own object URL from `file`, so a later change to the preview's
    // background can't revoke the one this job is using
    background: { ...background, url: null },
    aspect,
  };
}
