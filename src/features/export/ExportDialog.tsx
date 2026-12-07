"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, X } from "lucide-react";
import { CheckField, RangeField, SegmentedField, SelectField } from "@/components/ui";
import { ExportCancelled, startExport, type ExportResult } from "@/lib/export/exporter";
import {
  AUDIO_BITRATE,
  estimateBytes,
  exportSize,
  exportSupported,
  FPS_OPTIONS,
  probeEncoder,
  QUALITIES,
  supportedFormats,
  videoBitrate,
  type AudioQuality,
  type ContainerFormat,
  type FormatSupport,
} from "@/lib/export/formats";
import { formatClock } from "@/lib/time";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";

type Phase = "idle" | "running" | "done" | "error";
type Done = ExportResult & { url: string; filename: string };

export function ExportDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const lastTenth = useRef(-1);

  const audioFile = useProjectStore((s) => s.audioFile);
  const meta = useProjectStore((s) => s.meta);
  const lines = useProjectStore((s) => s.lines);
  const bgKind = useStyleStore((s) => s.background.kind);
  const aspect = useStyleStore((s) => s.aspect);
  const playerDuration = usePlayerStore((s) => s.duration);

  const [formats, setFormats] = useState<FormatSupport[]>([]);
  const [format, setFormat] = useState<ContainerFormat>("webm");
  const [shortSide, setShortSide] = useState(1080);
  const [fps, setFps] = useState(30);
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("original");
  const [probe, setProbe] = useState<"yes" | "no" | "unknown">("unknown");
  const [musicVolume, setMusicVolume] = useState(1);
  const [fadeOut, setFadeOut] = useState(0);
  const [videoSound, setVideoSound] = useState(false);
  const [videoSoundVolume, setVideoSoundVolume] = useState(0.5);

  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    const f = supportedFormats();
    setFormats(f);
    if (f.length && !f.some((x) => x.format === "webm")) setFormat(f[0].format);
  }, []);

  const total = playerDuration || meta?.duration || 0;
  const { width, height } = exportSize(aspect, shortSide);
  const estBytes = estimateBytes(width, height, fps, audioQuality, total);
  const sampleRate = meta?.sampleRate ?? null;

  useEffect(() => {
    let stale = false;
    void probeEncoder(format, width, height, fps).then((r) => !stale && setProbe(r));
    return () => {
      stale = true;
    };
  }, [format, width, height, fps]);
  const timedCount = lines.filter((l) => l.start !== null).length;
  const supported = exportSupported() && formats.length > 0;

  function discardResult() {
    setDone((d) => {
      if (d) URL.revokeObjectURL(d.url);
      return null;
    });
  }

  function open() {
    dialogRef.current?.showModal();
  }

  function reset() {
    discardResult();
    setPhase("idle");
    setError(null);
    setProgress(0);
  }

  async function start() {
    const { audioFile: audio } = useProjectStore.getState();
    if (!audio) return;
    usePlayerStore.getState().ws?.pause();
    discardResult();
    setError(null);
    setProgress(0);
    setElapsed(0);
    lastTenth.current = -1;
    setPhase("running");

    const { style, background, aspect } = useStyleStore.getState();
    const handle = startExport(
      { audio, lines: useProjectStore.getState().lines, style, background, aspect },
      {
        format,
        shortSide,
        fps,
        audioQuality,
        sampleRate,
        musicVolume,
        videoSoundVolume: videoSound && bgKind === "video" ? videoSoundVolume : 0,
        fadeOut,
      },
      {
        mount: mountRef.current,
        onProgress: (t, all) => {
          const tenth = Math.floor((t / all) * 1000); // update at 0.1% steps, not every frame
          if (tenth !== lastTenth.current) {
            lastTenth.current = tenth;
            setProgress(t / all);
            setElapsed(t);
          }
        },
      },
    );
    cancelRef.current = handle.cancel;

    try {
      const res = await handle.result;
      const title = (meta?.title ?? "lyric-video").replace(/[^\w\- ]+/g, "").trim() || "lyric-video";
      setDone({ ...res, url: URL.createObjectURL(res.blob), filename: `${title}.${res.ext}` });
      setPhase("done");
    } catch (e) {
      if (e instanceof ExportCancelled) {
        setPhase("idle");
      } else {
        setError(e instanceof Error ? e.message : "The export failed.");
        setPhase("error");
      }
    } finally {
      cancelRef.current = null;
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="flex items-center gap-2 rounded-md bg-stage px-4 py-1.5 text-sm font-semibold text-ink hover:brightness-110"
      >
        <Clapperboard aria-hidden className="size-4" />
        Export video
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="export-title"
        onCancel={(e) => phase === "running" && e.preventDefault()}
        onClose={() => phase !== "running" && reset()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-panel p-5 text-text"
      >
        <div className="mb-4 flex items-center">
          <h2 id="export-title" className="mr-auto text-lg font-semibold">
            Export video
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            disabled={phase === "running"}
            aria-label="Close"
            className="rounded-md p-2 text-mute hover:bg-raised hover:text-text disabled:opacity-40"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        {/* The live export canvas is drawn here while recording. */}
        <div ref={mountRef} className={phase === "running" ? "mb-4" : "hidden"} />

        {phase === "running" && (
          <div className="space-y-3">
            <div
              role="progressbar"
              aria-label="Export progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              className="h-2 overflow-hidden rounded-full bg-raised"
            >
              <div className="h-full bg-stage" style={{ width: `${progress * 100}%` }} />
            </div>
            <p className="tnum text-sm text-mute">
              Recording {formatClock(elapsed)} of {formatClock(total)}. Keep this tab open and in front.
            </p>
            <button
              type="button"
              onClick={() => cancelRef.current?.()}
              className="rounded-md border border-line px-4 py-2 text-sm hover:bg-raised"
            >
              Cancel export
            </button>
          </div>
        )}

        {phase === "done" && done && (
          <div className="space-y-3">
            <video src={done.url} controls className="max-h-80 w-full rounded-md bg-black" />
            <p className="tnum text-sm text-mute">
              {done.width}×{done.height} · {fps} fps · {done.ext.toUpperCase()} ·{" "}
              {(done.blob.size / 1e6).toFixed(1)} MB · {formatClock(done.durationSec)} · audio{" "}
              {Math.round(done.audioBitrate / 1000)} kbps
            </p>
            {done.achievedFps < fps * 0.92 && (
              <p role="status" className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">
                This computer drew about {Math.round(done.achievedFps)} frames per second while recording, below the{" "}
                {fps} you chose. For a smoother video, export again at a lower size or frame rate.
              </p>
            )}
            {done.interrupted && (
              <p role="status" className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">
                This tab was in the background while recording, so some frames may be repeated. Export again with the
                tab in front for a smooth result.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <a
                href={done.url}
                download={done.filename}
                className="flex items-center gap-2 rounded-lg bg-stage px-4 py-2 text-sm font-semibold text-ink hover:brightness-110"
              >
                <Download aria-hidden className="size-4" />
                Download {done.filename}
              </a>
              <button type="button" onClick={reset} className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-raised">
                Change settings
              </button>
            </div>
          </div>
        )}

        {(phase === "idle" || phase === "error") && (
          <div className="space-y-4">
            {phase === "error" && error && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                {error}
              </p>
            )}
            {!supported && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                This browser can't record video from a canvas. Try a current version of Chrome, Edge, Firefox or Safari.
              </p>
            )}
            {!audioFile && <p className="text-sm text-mute">Add a song first. Its length sets the length of the video.</p>}
            {audioFile && timedCount === 0 && (
              <p className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">
                No lines are timed yet, so the video will have no lyrics. Time them in the Sync tab first.
              </p>
            )}

            <SegmentedField
              label="Format"
              value={format}
              options={[
                { value: "webm" as ContainerFormat, label: formats.find((f) => f.format === "webm")?.label ?? "WebM" },
                { value: "mp4" as ContainerFormat, label: formats.find((f) => f.format === "mp4")?.label ?? "MP4" },
              ].filter((o) => formats.some((f) => f.format === o.value))}
              onChange={setFormat}
            />
            {formats.length > 0 && !formats.some((f) => f.format === "mp4") && (
              <p className="-mt-2 text-xs text-mute">
                This browser can't record MP4 directly. WebM plays in browsers, VLC and most editors.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="Size"
                value={shortSide}
                options={QUALITIES.map((q) => ({ value: q.shortSide, label: q.label }))}
                onChange={setShortSide}
              />
              <SelectField
                label="Frame rate"
                value={fps}
                options={FPS_OPTIONS.map((v) => ({ value: v, label: `${v} fps` }))}
                onChange={setFps}
              />
            </div>
            <p className="tnum -mt-1 text-xs text-mute">
              {width}×{height} · video about {(videoBitrate(width, height, fps) / 1e6).toFixed(0)} Mbps
              {total > 0 && ` · file about ${estBytes >= 1e9 ? (estBytes / 1e9).toFixed(1) + " GB" : Math.round(estBytes / 1e6) + " MB"}`}
            </p>
            {probe === "no" && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
                This browser's video encoder says it can't handle {width}×{height} at {fps} fps. Choose a smaller size or
                a lower frame rate.
              </p>
            )}
            {(shortSide >= 1440 || (shortSide >= 1080 && fps === 60)) && (
              <p className="text-xs text-mute">
                Recording at this size and speed needs a fast computer. If the result stutters, a lower setting will
                look smoother.
              </p>
            )}
            {estBytes > 800e6 && (
              <p className="text-xs text-mute">
                That's a large file. Recording holds it in memory until it finishes, so a long song at this setting may
                run out. A lower size or frame rate is safer.
              </p>
            )}

            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold">Audio</legend>
              <SelectField
                label="Sound quality"
                value={audioQuality}
                options={[
                  {
                    value: "original" as AudioQuality,
                    label: `Original (${sampleRate ? `${sampleRate / 1000} kHz, ` : ""}${AUDIO_BITRATE.original / 1000} kbps)`,
                  },
                  { value: "high" as AudioQuality, label: `High (${AUDIO_BITRATE.high / 1000} kbps)` },
                  { value: "standard" as AudioQuality, label: `Standard (${AUDIO_BITRATE.standard / 1000} kbps)` },
                ]}
                onChange={setAudioQuality}
              />
              {audioQuality === "original" && (
                <p className="-mt-1 text-xs text-mute">
                  Keeps the song's own sample rate and uses the highest bitrate. The sound is still compressed, as in any
                  video file.
                  {format === "webm" && sampleRate && sampleRate !== 48000
                    ? " WebM stores audio at 48 kHz, so choose MP4 to keep the original rate exactly."
                    : ""}
                </p>
              )}
              <RangeField label="Music volume" value={musicVolume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={setMusicVolume} />
              <RangeField label="Fade out at the end" value={fadeOut} min={0} max={5} step={0.5} format={(v) => (v === 0 ? "Off" : `${v} s`)} onChange={setFadeOut} />
              {bgKind === "video" && (
                <>
                  <CheckField label="Mix in the background video's own sound" checked={videoSound} onChange={setVideoSound} />
                  {videoSound && (
                    <RangeField label="Background video volume" value={videoSoundVolume} min={0.05} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={setVideoSoundVolume} />
                  )}
                </>
              )}
            </fieldset>

            <p className="text-sm text-mute">
              Export records in real time{total > 0 ? `, so it takes about ${formatClock(total)}` : ""}. It runs silently,
              and the tab needs to stay open and in front.
            </p>

            <button
              type="button"
              onClick={() => void start()}
              disabled={!audioFile || !supported}
              className="rounded-lg bg-stage px-5 py-2.5 font-semibold text-ink hover:brightness-110 disabled:opacity-40"
            >
              Start export
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
