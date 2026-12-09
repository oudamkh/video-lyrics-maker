import { detectDevice } from "./device";
import { ExportError } from "./errors";

/**
 * Browsers (iOS Safari above all) keep an AudioContext silent until it's started inside a tap.
 * A queued export starts later, outside any tap, so the context is created and resumed here, in
 * the tap that adds the job, and then reused by every job. Without this an export on a phone
 * would record a stopped clock and hang.
 */
let shared: AudioContext | null = null;

function getShared(): AudioContext {
  if (!shared || shared.state === "closed") shared = new AudioContext({ latencyHint: "playback" });
  return shared;
}

/** Call synchronously from a click or tap handler. */
export function unlockAudio(): void {
  if (typeof AudioContext === "undefined") return;
  try {
    const ac = getShared();
    void ac.resume().catch(() => {});
    // Playing one silent sample finishes the unlock on older iOS versions.
    const src = ac.createBufferSource();
    src.buffer = ac.createBuffer(1, 1, 22050);
    src.connect(ac.destination);
    src.start(0);
  } catch {
    /* the export will report it if audio really is unavailable */
  }
}

async function ensureRunning(ac: AudioContext, ms = 1500): Promise<boolean> {
  const running = () => ac.state === "running"; // re-read after each await; TS would narrow a property
  if (running()) return true;
  await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, ms))]);
  return running();
}

/**
 * The context an export mixes in. On desktop, "original" sound quality asks for a context at the
 * song's own sample rate; if that can't start, or on phones, the unlocked shared one is used.
 */
export async function acquireAudioContext(o: {
  sampleRate: number | null;
}): Promise<{ ac: AudioContext; owned: boolean }> {
  if (typeof AudioContext === "undefined") throw new ExportError("unsupported", "This browser can't mix audio.");

  const wantsOwn = o.sampleRate && !detectDevice().mobile && shared?.sampleRate !== o.sampleRate;
  if (wantsOwn) {
    try {
      const own = new AudioContext({ sampleRate: o.sampleRate as number, latencyHint: "playback" });
      if (await ensureRunning(own)) return { ac: own, owned: true };
      void own.close().catch(() => {});
    } catch {
      /* unsupported rate: use the shared context */
    }
  }

  const ac = getShared();
  if (!(await ensureRunning(ac))) {
    throw new ExportError(
      "audio-blocked",
      "The browser blocked audio. Tap Add to queue again, and keep this tab in front.",
    );
  }
  return { ac, owned: false };
}
