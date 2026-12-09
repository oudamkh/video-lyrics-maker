/**
 * Decoding a song is slow and holds a lot of memory (a 5-minute stereo track is about 110 MB), so a
 * run of exports of the same song, such as one per video shape, decodes it once. Only the last
 * decode is kept, and the queue clears it as soon as it goes idle.
 */
let cached: { file: File; rate: number; buffer: AudioBuffer } | null = null;

export async function decodeAudio(ac: AudioContext, file: File): Promise<AudioBuffer> {
  if (cached && cached.file === file && cached.rate === ac.sampleRate) return cached.buffer;
  cached = null;
  const buffer = await ac.decodeAudioData(await file.arrayBuffer());
  cached = { file, rate: ac.sampleRate, buffer };
  return buffer;
}

export function clearDecodeCache() {
  cached = null;
}
