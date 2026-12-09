import {
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  getFirstEncodableAudioCodec,
  type InputAudioTrack,
} from "mediabunny";
import { AUDIO_BITRATE } from "@/lib/export/formats";
import { EngineError, type EngineJob } from "./protocol";

/** Apply volume and a linear fade-out to a decoded audio sample. */
function gainProcessor(volume: number, fadeOut: number, duration: number) {
  if (volume === 1 && fadeOut <= 0) return undefined;
  return (sample: AudioSample): AudioSample => {
    const n = sample.numberOfFrames;
    const ch = sample.numberOfChannels;
    const out = new Float32Array(n * ch);
    const plane = new Float32Array(n);
    for (let c = 0; c < ch; c++) {
      sample.copyTo(plane, { planeIndex: c, format: "f32-planar" });
      for (let i = 0; i < n; i++) {
        const t = sample.timestamp + i / sample.sampleRate;
        const fade = fadeOut > 0 ? Math.min(1, Math.max(0, (duration - t) / fadeOut)) : 1;
        out[c * n + i] = plane[i] * volume * fade;
      }
    }
    return new AudioSample({ data: out, format: "f32-planar", numberOfChannels: ch, sampleRate: sample.sampleRate, timestamp: sample.timestamp });
  };
}

export interface AudioStage {
  source: AudioSampleSource | EncodedAudioPacketSource;
  codec: string;
  /** the song's own packets are copied into the file, bit for bit */
  passthrough: boolean;
  /** feed the whole track to the muxer, up to `duration` seconds */
  run(cancelled: () => boolean): Promise<void>;
}

/**
 * Stage 5 of the pipeline: the song, through a WebCodecs AudioEncoder (via mediabunny, which also takes care
 * of resampling and channel mixing), or copied untouched when the song's codec already fits the container.
 */
export async function createAudioStage(job: EngineJob, track: InputAudioTrack, duration: number): Promise<AudioStage> {
  const mp4 = job.format === "mp4";
  const { volume, fadeOut, quality } = job.audio;
  const cancelledError = () => new EngineError("cancelled", "Export cancelled");

  const canCopy =
    quality === "original" && volume === 1 && fadeOut <= 0 && !!track.codec && (mp4 ? track.codec === "aac" : track.codec === "opus" || track.codec === "vorbis");

  if (canCopy) {
    const source = new EncodedAudioPacketSource(track.codec!);
    return {
      source,
      codec: track.codec!,
      passthrough: true,
      async run(cancelled) {
        const config = await track.getDecoderConfig();
        let first = true;
        for await (const packet of new EncodedPacketSink(track).packets()) {
          if (cancelled()) throw cancelledError();
          if (packet.timestamp >= duration) break;
          await source.add(packet, first && config ? { decoderConfig: config } : undefined);
          first = false;
        }
      },
    };
  }

  const channels = Math.min(2, track.numberOfChannels);
  const rate = mp4 ? Math.min(track.sampleRate, 48000) : 48000; // Opus always runs at 48 kHz
  const codec = await getFirstEncodableAudioCodec(mp4 ? ["aac"] : ["opus"], { numberOfChannels: channels, sampleRate: rate, bitrate: AUDIO_BITRATE[quality] });
  if (!codec) {
    throw new EngineError("no-audio-encoder", mp4 ? "This browser can't encode AAC audio. Try WebM, or a browser with AAC support." : "This browser can't encode Opus audio.");
  }
  const source = new AudioSampleSource({
    codec,
    bitrate: AUDIO_BITRATE[quality],
    transform: { numberOfChannels: channels, sampleRate: rate, process: gainProcessor(volume, fadeOut, duration) },
  });
  return {
    source,
    codec,
    passthrough: false,
    async run(cancelled) {
      for await (const sample of new AudioSampleSink(track).samples(0, duration)) {
        if (cancelled()) {
          sample.close();
          throw cancelledError();
        }
        await source.add(sample);
        sample.close();
      }
    },
  };
}
