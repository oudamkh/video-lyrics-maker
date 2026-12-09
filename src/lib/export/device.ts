export interface NavLike {
  userAgent?: string;
  maxTouchPoints?: number;
  platform?: string;
  deviceMemory?: number;
  userAgentData?: { mobile?: boolean };
}

export interface DeviceInfo {
  mobile: boolean;
  ios: boolean;
  memoryGB: number | null;
}

export function detectDevice(nav: NavLike | undefined = typeof navigator === "undefined" ? undefined : navigator): DeviceInfo {
  if (!nav) return { mobile: false, ios: false, memoryGB: null };
  const ua = nav.userAgent ?? "";
  // iPadOS reports itself as a Mac but has a touch screen.
  const ipad = /Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1;
  const ios = /iPhone|iPad|iPod/.test(ua) || ipad;
  const mobile = ios || nav.userAgentData?.mobile === true || /Android|Mobile/i.test(ua);
  return { mobile, ios, memoryGB: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null };
}

export interface ExportLimits {
  maxShortSide: number;
  maxFps: number;
  mobile: boolean;
  ios: boolean;
  lowMemory: boolean;
  /** rough ceiling for what an export may hold in memory, in bytes */
  memoryBudget: number;
}

export function exportLimits(d: DeviceInfo): ExportLimits {
  const lowMemory = d.memoryGB !== null && d.memoryGB <= 2;
  if (!d.mobile) {
    return { maxShortSide: 2160, maxFps: 60, mobile: false, ios: false, lowMemory, memoryBudget: 2e9 };
  }
  return {
    maxShortSide: lowMemory ? 720 : 1080,
    maxFps: 30,
    mobile: true,
    ios: d.ios,
    lowMemory,
    memoryBudget: lowMemory ? 250e6 : 500e6,
  };
}

export function defaultSettings(l: ExportLimits): { shortSide: number; fps: number } {
  return { shortSide: Math.min(l.mobile ? 720 : 1080, l.maxShortSide), fps: 30 };
}

/** What an export holds at its peak: the decoded song, the encoded file's copy, and the recording. */
export function estimateMemoryBytes(p: {
  seconds: number;
  sampleRate: number | null;
  fileBytes: number;
  outputBytes: number;
}): number {
  const decoded = p.seconds * (p.sampleRate ?? 48000) * 2 * 4; // stereo, 32-bit float
  return decoded + p.fileBytes * 2 + p.outputBytes;
}

export function memoryRisk(estimate: number, l: ExportLimits): "ok" | "high" {
  return estimate > l.memoryBudget ? "high" : "ok";
}
