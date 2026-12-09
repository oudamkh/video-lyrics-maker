"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Gauge, ListPlus, X } from "lucide-react";
import { CheckField, RangeField, SegmentedField, SelectField } from "@/components/ui";
import {
  AUDIO_BITRATE,
  estimateBytes,
  exportSize,
  FPS_OPTIONS,
  QUALITIES,
  videoBitrate,
  type AudioQuality,
  type BitrateProfile,
  type ContainerFormat,
} from "@/lib/export/formats";
import { benchmarkRender, defaultPresetId, deviceInfo, maxShortSide, PRESETS, type Benchmark, type DeviceInfo } from "@/lib/device";
import type { EncoderPreference, VideoCodecChoice } from "@/lib/export-engine/codecs";
import { audioCopyPossible, CODECS_FOR, defaultCodec, engineAvailable, probeEngine } from "@/lib/export-engine/support";
import type { Smoothing } from "@/lib/export-engine/timeline";
import { enqueueExport, useQueueStore } from "@/lib/queue/queue";
import type { Engine } from "@/lib/queue/types";
import { layersFromTracks } from "@/lib/tracks";
import { formatClock } from "@/lib/time";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import { useUiStore } from "@/store/ui-store";
import { useWatermarkStore } from "@/store/watermark-store";
import { QueueList } from "./QueueList";
import { WatermarkSection } from "./WatermarkSection";

const CODEC_LABEL: Record<VideoCodecChoice, string> = {
  avc: "H.264 (plays everywhere)",
  vp9: "VP9 (smaller files)",
  av1: "AV1 (smallest, slowest)",
};

type Probe = { ok: true; profile: string; codecString: string; acceleration: string } | { ok: false; reason: string } | null;

export function ExportDialog() {
  const open = useUiStore((s) => s.exportOpen);
  const setOpen = useUiStore((s) => s.setExportOpen);
  const setMount = useUiStore((s) => s.setExportMount);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const audioFile = useProjectStore((s) => s.audioFile);
  const meta = useProjectStore((s) => s.meta);
  const tracks = useProjectStore((s) => s.tracks);
  const bgKind = useStyleStore((s) => s.background.kind);
  const aspect = useStyleStore((s) => s.aspect);
  const playerDuration = usePlayerStore((s) => s.duration);
  const wmEnabled = useWatermarkStore((s) => s.config.enabled);
  const jobs = useQueueStore((s) => s.jobs);
  const running = jobs.find((j) => j.status === "running");
  const waiting = jobs.filter((j) => j.status === "queued").length;

  // Browser capabilities are read after hydration: reading them during render would make the server's HTML
  // differ from the browser's. null = not known yet; treated as "available" for display.
  const [device, setDevice] = useState<DeviceInfo>({ mobile: false, touch: false, memoryGb: null, cores: 4 });
  const [engineKnown, setEngineKnown] = useState<boolean | null>(null);
  const studioOk = engineKnown ?? true;
  useEffect(() => {
    setDevice(deviceInfo());
    setEngineKnown(engineAvailable());
  }, []);

  const [engine, setEngine] = useState<Engine>("studio");
  const [presetId, setPresetId] = useState<string>("balanced");
  const [format, setFormat] = useState<ContainerFormat>("mp4");
  const [codec, setCodec] = useState<VideoCodecChoice>("avc");
  const [shortSide, setShortSide] = useState(1080);
  const [fps, setFps] = useState(30);
  const [profile, setProfile] = useState<BitrateProfile>("balanced");
  const [smoothing, setSmoothing] = useState<Smoothing>("auto");
  const [encoder, setEncoder] = useState<EncoderPreference>("auto");
  const [verify, setVerify] = useState(true);
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("original");
  const [musicVolume, setMusicVolume] = useState(1);
  const [fadeOut, setFadeOut] = useState(0);
  const [videoSound, setVideoSound] = useState(false);
  const [videoSoundVolume, setVideoSoundVolume] = useState(0.5);

  const [note, setNote] = useState<{ kind: "error" | "warn"; text: string } | null>(null);
  const [bench, setBench] = useState<Benchmark | "running" | null>(null);
  const [probe, setProbe] = useState<Probe>(null);
  const [busy, setBusy] = useState(false);

  // sync with the shared "open" flag (keyboard shortcut, header button)
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    setMount(mountRef.current);
    return () => setMount(null);
  }, [setMount]);

  // device-aware defaults, once the device is known. MP4 (H.264) is the target; WebM only if H.264 can't be encoded here.
  useEffect(() => {
    if (engineKnown === null) return;
    const p = PRESETS.find((x) => x.id === defaultPresetId(device)) ?? PRESETS[1];
    setPresetId(p.id);
    setShortSide(p.shortSide);
    setFps(p.fps);
    setProfile(p.profile);
    if (!engineKnown) return setEngine("compat");
    const { width, height } = exportSize("16:9", p.shortSide);
    void probeEngine({ format: "mp4", codec: "avc", width, height, fps: p.fps, bitrate: videoBitrate(width, height, p.fps, p.profile), audio: "original", encoder: "auto" }).then((r) => {
      if (!r.ok) {
        setFormat("webm");
        setCodec("vp9");
      }
    });
  }, [device, engineKnown]);

  const { width, height } = exportSize(aspect, shortSide);
  const total = playerDuration || meta?.duration || 0;
  const bitrate = videoBitrate(width, height, fps, profile);
  const est = estimateBytes(width, height, fps, audioQuality, total, profile);
  const timedCount = tracks.reduce((n, t) => n + (t.visible ? t.lines.filter((l) => l.start !== null).length : 0), 0);
  const heavy = shortSide > maxShortSide(device);

  // does this browser encode the chosen combination?
  useEffect(() => {
    if (!open || engine !== "studio") return setProbe(null);
    let stale = false;
    const audioCopy = audioQuality === "original" && musicVolume === 1 && fadeOut <= 0 && audioCopyPossible(meta?.codec, format);
    void probeEngine({ format, codec, width, height, fps, bitrate, audio: audioQuality, encoder, audioCopy }).then((r) => {
      if (stale) return;
      setProbe(r.ok ? { ok: true, ...r.plan } : { ok: false, reason: r.reason });
    });
    return () => {
      stale = true;
    };
  }, [open, engine, format, codec, width, height, fps, bitrate, audioQuality, encoder, musicVolume, fadeOut, meta?.codec]);

  function pickFormat(f: ContainerFormat) {
    setFormat(f);
    if (!CODECS_FOR[f].includes(codec)) setCodec(defaultCodec(f));
  }
  function applyPreset(id: string) {
    setPresetId(id);
    const p = PRESETS.find((x) => x.id === id);
    if (p) {
      setShortSide(p.shortSide);
      setFps(p.fps);
      setProfile(p.profile);
    }
  }
  const custom = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPresetId("custom");
  };

  async function runBench() {
    setBench("running");
    setBench(await benchmarkRender(layersFromTracks(useProjectStore.getState().tracks), width, height));
  }

  async function add() {
    setBusy(true);
    setNote(null);
    const r = await enqueueExport({
      engine,
      format,
      codec,
      smoothing,
      encoder,
      verify,
      shortSide,
      fps,
      profile,
      audioQuality,
      musicVolume,
      fadeOut,
      videoSoundVolume: engine === "compat" && videoSound && bgKind === "video" ? videoSoundVolume : 0,
      watermark: wmEnabled,
    });
    setBusy(false);
    if (!r.ok) setNote({ kind: "error", text: r.error });
    else usePlayerStore.getState().ws?.pause();
  }

  const benchWarn =
    bench && bench !== "running" && bench.fps < fps * 1.3
      ? `This device drew about ${Math.round(bench.fps)} frames per second at ${width}×${height}, so the export will take longer than the song. A smaller size or lower frame rate will be quicker.`
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-10 items-center gap-2 rounded-md bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110 sm:min-h-0"
      >
        <Clapperboard aria-hidden className="size-4" />
        {running ? `Exporting ${Math.round(running.progress * 100)}%` : "Export video"}
        {waiting > 0 && <span className="rounded-full bg-ink/20 px-1.5 text-xs">+{waiting}</span>}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="export-title"
        onClose={() => setOpen(false)}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-panel p-4 text-text backdrop:bg-black/70 max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none sm:p-5"
      >
        <div className="mb-3 flex items-center">
          <h2 id="export-title" className="mr-auto text-lg font-semibold">
            Export video
          </h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-10 place-items-center rounded-md text-mute hover:bg-raised hover:text-text">
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div className="space-y-5">
          {!audioFile && <p className="text-sm text-mute">Add a song first. Its length sets the length of the video.</p>}
          {audioFile && timedCount === 0 && (
            <p className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">No lines are timed yet, so the video will have no lyrics. Time them in the Sync tab first.</p>
          )}
          {engineKnown === false && (
            <p role="alert" className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">
              This browser can't do frame-exact WebCodecs export, so only the compatibility recorder is available. It records the preview as it plays, so
              frame timing depends on how busy this device is. For exact, smooth output use current Chrome, Edge or Safari.
            </p>
          )}
          {note && (
            <p role="alert" className={`rounded-lg border px-3 py-2 text-sm ${note.kind === "error" ? "border-red-400/40 bg-red-400/10 text-red-200" : "border-stage/50 bg-stage/10"}`}>
              {note.text}
            </p>
          )}

          <section aria-label="Quality" className="space-y-3">
            <div role="radiogroup" aria-label="Preset" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={presetId === p.id}
                  onClick={() => applyPreset(p.id)}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm ${presetId === p.id ? "border-stage bg-stage/10" : "border-line hover:bg-raised"}`}
                >
                  <span className="block font-semibold">{p.label}</span>
                  <span className="block text-xs text-mute">{p.shortSide}p · {p.fps} fps</span>
                </button>
              ))}
            </div>
            {presetId !== "custom" && <p className="text-xs text-mute">{PRESETS.find((p) => p.id === presetId)?.hint}</p>}

            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="Size"
                value={shortSide}
                options={QUALITIES.map((q) => ({ value: q.shortSide, label: q.label + (q.shortSide > maxShortSide(device) ? " (heavy)" : "") }))}
                onChange={custom(setShortSide)}
              />
              <SelectField label="Frame rate" value={fps} options={FPS_OPTIONS.map((v) => ({ value: v as number, label: `${v} fps` }))} onChange={custom(setFps)} />
              <SegmentedField
                label="Container"
                value={format}
                options={[
                  { value: "mp4" as ContainerFormat, label: "MP4" },
                  { value: "webm" as ContainerFormat, label: "WebM" },
                ]}
                onChange={pickFormat}
              />
              <SelectField label="File size" value={profile} options={[{ value: "small" as BitrateProfile, label: "Smaller" }, { value: "balanced" as BitrateProfile, label: "Balanced" }, { value: "best" as BitrateProfile, label: "Best quality" }]} onChange={custom(setProfile)} />
            </div>
            <SelectField label="Video codec" value={codec} options={CODECS_FOR[format].map((c) => ({ value: c, label: CODEC_LABEL[c] }))} onChange={setCodec} />

            <p className="tnum text-xs text-mute">
              {width}×{height} · {fps} fps · video about {(bitrate / 1e6).toFixed(1)} Mbps
              {total > 0 && ` · file about ${est >= 1e9 ? (est / 1e9).toFixed(1) + " GB" : Math.round(est / 1e6) + " MB"}`}
            </p>
            {engine === "studio" && probe?.ok && (
              <p className="text-xs text-mute" data-testid="plan">
                Encoder: {probe.profile} profile ({probe.codecString}), {probe.acceleration === "prefer-software" ? "software" : probe.acceleration === "prefer-hardware" ? "hardware if available" : "browser's choice"}.
              </p>
            )}
            {heavy && <p className="text-xs text-mute">This size is more than most {device.mobile ? "phones" : "of this device's memory"} handle well. If the export fails, pick a smaller one.</p>}
            {engine === "studio" && probe && !probe.ok && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                {probe.reason} Try a smaller size, {format === "mp4" ? "WebM" : "MP4"}, or another codec.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void runBench()} disabled={bench === "running"} className="flex min-h-10 items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-50 sm:min-h-0">
                <Gauge aria-hidden className="size-4" /> {bench === "running" ? "Testing…" : "Test this device"}
              </button>
              {bench && bench !== "running" && <span className="tnum text-xs text-mute">Draws {Math.round(bench.fps)} frames/s at this size ({bench.msPerFrame.toFixed(1)} ms each)</span>}
            </div>
            {benchWarn && <p className="text-xs text-stage">{benchWarn}</p>}
          </section>

          <details className="rounded-lg border border-line p-3">
            <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">Smoothness and accuracy</summary>
            <div className="mt-3 space-y-3">
              <SelectField
                label="Motion smoothing"
                value={String(smoothing)}
                options={[
                  { value: "auto", label: "Auto (4 samples up to 30 fps, 2 up to 60)" },
                  { value: "off", label: "Off (sharpest edges)" },
                  { value: "2", label: "2 samples" },
                  { value: "4", label: "4 samples" },
                  { value: "8", label: "8 samples (softest)" },
                ]}
                onChange={(v) => setSmoothing(v === "auto" || v === "off" ? v : (Number(v) as Smoothing))}
              />
              <p className="text-xs text-mute">
                Each frame is the average of several moments inside it, like a camera shutter, so the moving highlight and fades glide instead of stepping. Only frames where something moves cost extra time.
              </p>
              <SelectField
                label="Encoder"
                value={encoder}
                options={[
                  { value: "auto" as EncoderPreference, label: "Automatic (hardware if available)" },
                  { value: "hardware" as EncoderPreference, label: "Hardware only" },
                  { value: "software" as EncoderPreference, label: "Software (same file on every machine)" },
                ]}
                onChange={setEncoder}
              />
              <p className="text-xs text-mute">
                Frames and timestamps are exact either way. Hardware is faster and often offers better H.264 profiles; a software encoder is what to pick if you need byte-identical files from run to run.
              </p>
              <CheckField label="Check the finished file against the renderer" checked={verify} onChange={setVerify} />
              <p className="text-xs text-mute">Decodes six frames back from the file and confirms each one is the right frame number, with audio and video the same length.</p>
            </div>
          </details>

          <details className="rounded-lg border border-line p-3">
            <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">Audio</summary>
            <div className="mt-3 space-y-3">
              <SelectField
                label="Sound quality"
                value={audioQuality}
                options={[
                  { value: "original" as AudioQuality, label: `Original (${meta?.sampleRate ? `${meta.sampleRate / 1000} kHz, ` : ""}up to ${AUDIO_BITRATE.original / 1000} kbps)` },
                  { value: "high" as AudioQuality, label: `High (${AUDIO_BITRATE.high / 1000} kbps)` },
                  { value: "standard" as AudioQuality, label: `Standard (${AUDIO_BITRATE.standard / 1000} kbps)` },
                ]}
                onChange={setAudioQuality}
              />
              {audioQuality === "original" && (
                <p className="text-xs text-mute">An AAC song going into MP4, or an Opus / Vorbis song going into WebM, is copied into the video untouched. Anything else is re-encoded at the highest bitrate.</p>
              )}
              <RangeField label="Music volume" value={musicVolume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={setMusicVolume} />
              <RangeField label="Fade out at the end" value={fadeOut} min={0} max={5} step={0.5} format={(v) => (v === 0 ? "Off" : `${v} s`)} onChange={setFadeOut} />
            </div>
          </details>

          <details className="rounded-lg border border-line p-3" open={wmEnabled}>
            <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">License watermark</summary>
            <div className="mt-3">
              <WatermarkSection />
            </div>
          </details>

          <details className="rounded-lg border border-line p-3">
            <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">Method</summary>
            <div className="mt-3 space-y-3">
              <SegmentedField
                label="Export method"
                value={engine}
                options={[
                  { value: "studio" as Engine, label: "Studio (frame-exact)" },
                  { value: "compat" as Engine, label: "Compatibility recorder" },
                ]}
                onChange={(v) => (studioOk || v === "compat") && setEngine(v)}
              />
              <p className="text-xs text-mute">
                Studio renders every frame at its exact time in a background worker and encodes it with WebCodecs: the same project always gives the same frames and timing, and it usually finishes faster than the song.
                The compatibility recorder films the preview as it plays (MediaRecorder), so dropped or uneven frames are possible. It exists only for browsers without WebCodecs.
              </p>
              {engine === "compat" && bgKind === "video" && (
                <>
                  <CheckField label="Mix in the background video's own sound" checked={videoSound} onChange={setVideoSound} />
                  {videoSound && <RangeField label="Background video volume" value={videoSoundVolume} min={0.05} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={setVideoSoundVolume} />}
                </>
              )}
            </div>
          </details>

          <div ref={mountRef} className={running?.settings.engine === "compat" ? "" : "hidden"} />

          <button
            type="button"
            onClick={() => void add()}
            disabled={!audioFile || busy || (engine === "studio" && probe?.ok === false)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-stage px-5 py-2.5 font-semibold text-ink hover:brightness-110 disabled:opacity-40 sm:w-auto"
          >
            <ListPlus aria-hidden className="size-4" />
            {running || waiting ? "Add to queue" : "Start export"}
          </button>
          <p className="text-xs text-mute">
            Each export uses a copy of your project from the moment you add it, so you can keep editing while it runs.
            {total > 0 && engine === "compat" ? ` The compatibility recorder takes about ${formatClock(total)}.` : ""}
          </p>

          <QueueList />
        </div>
      </dialog>
    </>
  );
}
