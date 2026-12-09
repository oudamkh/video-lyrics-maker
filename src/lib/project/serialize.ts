import { extractAudioMetadata } from "@/lib/audio-metadata";
import { useProjectStore } from "@/store/project-store";
import { DEFAULT_STYLE, useStyleStore } from "@/store/style-store";
import { useTimelineStore } from "@/store/timeline-store";
import { useWatermarkStore } from "@/store/watermark-store";
import { PROJECT_VERSION, type ProjectData } from "./schema";

export interface Snapshot {
  data: ProjectData;
  audio: File | null;
  background: File | null;
}

export function snapshot(): Snapshot {
  const p = useProjectStore.getState();
  const s = useStyleStore.getState();
  const tl = useTimelineStore.getState();
  return {
    data: {
      version: PROJECT_VERSION,
      savedAt: Date.now(),
      title: p.meta?.title,
      audio: p.audioFile ? { fileName: p.audioFile.name, mime: p.audioFile.type || "audio/mpeg" } : null,
      tracks: p.tracks.map((t) => ({
        id: t.id,
        name: t.name,
        visible: t.visible,
        lines: t.lines,
        lrcMeta: t.lrcMeta,
        style: t.style,
      })),
      activeTrackId: p.activeTrackId,
      background: {
        kind: s.background.kind,
        color: s.background.color,
        dim: s.background.dim,
        fileName: s.background.fileName,
        mime: s.background.file?.type ?? null,
      },
      aspect: s.aspect,
      watermark: useWatermarkStore.getState().config,
      timeline: { pps: tl.pps, snapOn: tl.snapOn, snapStep: tl.snapStep },
    },
    audio: p.audioFile,
    background: s.background.file,
  };
}

export function isEmptyProject(): boolean {
  const p = useProjectStore.getState();
  return !p.audioFile && p.tracks.every((t) => t.lines.length === 0);
}

/** Replace the whole editor state with a loaded project. */
export async function applyProject(data: ProjectData, audio: File | null, background: File | null) {
  const project = useProjectStore.getState();
  if (audio) project.setAudio(audio, await extractAudioMetadata(audio));
  else project.clearAudio();

  const tracks = data.tracks.map((t) => ({ ...t, style: { ...DEFAULT_STYLE, ...t.style } }));
  useProjectStore.getState().hydrateTracks({ tracks, activeTrackId: data.activeTrackId });
  const active = tracks.find((t) => t.id === data.activeTrackId) ?? tracks[0];
  useStyleStore.getState().restore({
    style: active.style,
    color: data.background.color,
    dim: data.background.dim,
    file: background,
    aspect: data.aspect,
  });
  useTimelineStore.getState().restore(data.timeline ?? {});
  if (data.watermark) useWatermarkStore.getState().restore(data.watermark);
}

export function resetProject() {
  useProjectStore.getState().reset();
  useStyleStore.getState().reset();
  useTimelineStore.getState().restore({});
}
