import { parseBlob, selectCover } from "music-metadata";
import type { AudioMeta } from "@/types/lyrics";

export async function extractAudioMetadata(file: File): Promise<AudioMeta> {
  const fallbackTitle = file.name.replace(/\.[^.]+$/, "");
  try {
    const m = await parseBlob(file);
    const cover = selectCover(m.common.picture);
    const coverUrl = cover
      ? URL.createObjectURL(new Blob([cover.data as BlobPart], { type: cover.format }))
      : null;
    return {
      title: m.common.title ?? fallbackTitle,
      artist: m.common.artist ?? null,
      album: m.common.album ?? null,
      duration: m.format.duration ?? null,
      bitrate: m.format.bitrate ? Math.round(m.format.bitrate / 1000) : null,
      sampleRate: m.format.sampleRate ?? null,
      codec: m.format.codec ?? null,
      coverUrl,
    };
  } catch {
    return {
      title: fallbackTitle,
      artist: null,
      album: null,
      duration: null,
      bitrate: null,
      sampleRate: null,
      codec: null,
      coverUrl: null,
    };
  }
}
