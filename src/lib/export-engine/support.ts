import type { AudioQuality, ContainerFormat } from "@/lib/export/formats";
import { planVideoEncoder, type EncoderPreference, type VideoCodecChoice } from "./codecs";

/** Can this browser run the WebCodecs export at all? (Codec support for a given size is checked separately.) */
export function engineAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof VideoEncoder !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof createImageBitmap !== "undefined"
  );
}

/** Codecs each container can carry. MP4 is H.264 by default; WebM is VP9 (AV1 is allowed in both). */
export const CODECS_FOR: Record<ContainerFormat, VideoCodecChoice[]> = {
  mp4: ["avc", "vp9", "av1"],
  webm: ["vp9", "av1"],
};
/** Can the song's own audio go into this container untouched (no audio encoder needed)? */
export function audioCopyPossible(codecName: string | null | undefined, format: ContainerFormat): boolean {
  if (!codecName) return false;
  if (format === "mp4") return /aac|mp4a/i.test(codecName);
  return /opus|vorbis/i.test(codecName);
}

export const defaultCodec = (format: ContainerFormat): VideoCodecChoice => (format === "mp4" ? "avc" : "vp9");

/** Asks the browser whether this exact size, codec and audio setting will encode, before a job is queued. */
export async function probeEngine(o: {
  format: ContainerFormat;
  codec: VideoCodecChoice;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  audio: AudioQuality;
  encoder: EncoderPreference;
  /** the song will be copied into the file as it is, so no audio encoder is needed */
  audioCopy?: boolean;
}): Promise<{ ok: true; plan: { profile: string; codecString: string; acceleration: string } } | { ok: false; reason: string }> {
  if (!engineAvailable()) return { ok: false, reason: "This browser doesn't support WebCodecs video encoding." };
  const plan = await planVideoEncoder({ codec: o.codec, width: o.width, height: o.height, fps: o.fps, bitrate: o.bitrate, preference: o.encoder });
  const name = { avc: "H.264", vp9: "VP9", av1: "AV1" }[o.codec];
  if (!plan) return { ok: false, reason: `No ${name} encoder for ${o.width}×${o.height} at ${o.fps} fps${o.encoder === "software" ? " in software" : ""}.` };
  if (o.audioCopy) return { ok: true, plan: { profile: plan.profile, codecString: plan.codecString, acceleration: plan.acceleration } };
  const mb = await import("mediabunny");
  const a = await mb.getFirstEncodableAudioCodec(o.format === "mp4" ? ["aac"] : ["opus"], {
    numberOfChannels: 2,
    sampleRate: o.format === "mp4" ? 44100 : 48000,
    bitrate: o.audio === "original" ? 320_000 : o.audio === "high" ? 192_000 : 128_000,
  });
  if (!a) return { ok: false, reason: o.format === "mp4" ? "No AAC audio encoder in this browser." : "No Opus audio encoder in this browser." };
  return { ok: true, plan: { profile: plan.profile, codecString: plan.codecString, acceleration: plan.acceleration } };
}
