/** Choosing a WebCodecs video encoder configuration this browser will actually accept. */

export type VideoCodecChoice = "avc" | "vp9" | "av1";
export type EncoderPreference = "auto" | "hardware" | "software";

export interface VideoPlan {
  codec: VideoCodecChoice;
  codecString: string;
  /** what we asked the browser for; "hardware" is a request the browser may still satisfy in software */
  acceleration: HardwareAcceleration;
  config: VideoEncoderConfig;
  /** multiplier already applied to the bitrate for less efficient profiles */
  bitrateBoost: number;
  /** e.g. "High", "Constrained Baseline" */
  profile: string;
}

/** H.264 level from the pixel rate and picture size, so 4K and 60 fps ask for a level that allows them. */
export function avcLevel(width: number, height: number, fps: number): number {
  const rate = width * height * fps;
  const levels: [number, number][] = [
    [27.6e6, 0x1f], // 3.1
    [62.9e6, 0x28], // 4.0
    [133.8e6, 0x2a], // 4.2
    [151e6, 0x32], // 5.0
    [251.6e6, 0x33], // 5.1
  ];
  return levels.find(([max]) => rate <= max)?.[1] ?? 0x34; // 5.2
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

/** Best profile first. Hardware encoders usually offer High; the common software encoder only Constrained Baseline. */
export function avcCandidates(width: number, height: number, fps: number) {
  const l = hex2(avcLevel(width, height, fps));
  return [
    { string: `avc1.6400${l}`, profile: "High", boost: 1 },
    { string: `avc1.4D00${l}`, profile: "Main", boost: 1.1 },
    { string: `avc1.4200${l}`, profile: "Constrained Baseline", boost: 1.25 },
  ];
}

export function vp9Candidate(width: number, height: number, fps: number) {
  const rate = width * height * fps;
  const level = rate <= 27.7e6 ? "31" : rate <= 83.6e6 ? "41" : rate <= 534e6 ? "51" : "52";
  return { string: `vp09.00.${level}.08`, profile: "Profile 0", boost: 1 };
}

export function av1Candidate(width: number, height: number, fps: number) {
  const rate = width * height * fps;
  const level = rate <= 66.8e6 ? "08" : rate <= 133.7e6 ? "09" : rate <= 267.4e6 ? "12" : rate <= 534.8e6 ? "13" : "14";
  return { string: `av01.0.${level}M.08`, profile: "Main", boost: 1 };
}

const ACCEL: Record<EncoderPreference, HardwareAcceleration[]> = {
  auto: ["prefer-hardware", "no-preference"],
  hardware: ["prefer-hardware"],
  /** the software encoder gives the same bytes for the same frames on every machine */
  software: ["prefer-software"],
};

export interface PlanOptions {
  codec: VideoCodecChoice;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  preference: EncoderPreference;
}

/**
 * The first encoder configuration the browser supports, trying the best profile and the preferred kind of
 * encoder first. Quality settings are fixed here, not left to defaults: variable bitrate, quality-first latency
 * mode, and (for H.264) length-prefixed samples as MP4 wants.
 */
export async function planVideoEncoder(o: PlanOptions): Promise<VideoPlan | null> {
  const candidates = o.codec === "avc" ? avcCandidates(o.width, o.height, o.fps) : [o.codec === "vp9" ? vp9Candidate(o.width, o.height, o.fps) : av1Candidate(o.width, o.height, o.fps)];
  for (const accel of ACCEL[o.preference]) {
    for (const c of candidates) {
      const config: VideoEncoderConfig = {
        codec: c.string,
        width: o.width,
        height: o.height,
        framerate: o.fps,
        bitrate: Math.round(o.bitrate * c.boost),
        bitrateMode: "variable",
        latencyMode: "quality",
        hardwareAcceleration: accel,
        ...(o.codec === "avc" ? { avc: { format: "avc" as const } } : {}),
      };
      try {
        const r = await VideoEncoder.isConfigSupported(config);
        if (r.supported) return { codec: o.codec, codecString: c.string, acceleration: accel, config, bitrateBoost: c.boost, profile: c.profile };
      } catch {
        /* this combination isn't valid here; try the next */
      }
    }
  }
  return null;
}
