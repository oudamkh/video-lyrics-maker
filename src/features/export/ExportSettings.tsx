"use client";

import { useEffect, useState } from "react";
import { CheckField, RangeField, SegmentedField, SelectField } from "@/components/ui";
import { detectDevice, defaultSettings, estimateMemoryBytes, exportLimits, memoryRisk, type ExportLimits } from "@/lib/export/device";
import type { ExportOptions } from "@/lib/export/exporter";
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
import { ASPECTS } from "@/lib/aspect";
import { DEFAULT_WATERMARK, type WatermarkSpec } from "@/lib/render/watermark";
import { formatClock } from "@/lib/time";
import { useLicenseStore } from "@/store/license-store";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { AspectKey } from "@/types/style";
import { LicenseSection, type WatermarkChoice } from "./LicenseSection";

const bytesText = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);

/** Everything you choose for one export. Adding to the queue snapshots the project and these choices. */
export function ExportSettings({
  onAdd,
}: Readonly<{ onAdd: (opts: ExportOptions, aspect: AspectKey) => void }>) {
  const audioFile = useProjectStore((s) => s.audioFile);
  const meta = useProjectStore((s) => s.meta);
  const lines = useProjectStore((s) => s.lines);
  const bgKind = useStyleStore((s) => s.background.kind);
  const previewAspect = useStyleStore((s) => s.aspect);
  const playerDuration = usePlayerStore((s) => s.duration);
  const licenseToken = useLicenseStore((s) => s.token);
  const licensed = useLicenseStore((s) => s.status.state === "valid");

  const [limits, setLimits] = useState<ExportLimits>(() => exportLimits({ mobile: false, ios: false, memoryGB: null }));
  const [formats, setFormats] = useState<FormatSupport[]>([]);
  const [format, setFormat] = useState<ContainerFormat>("webm");
  const [aspect, setAspect] = useState<AspectKey | null>(null); // null follows the preview's shape
  const [shortSide, setShortSide] = useState(1080);
  const [fps, setFps] = useState(30);
  const [audioQuality, setAudioQuality] = useState<AudioQuality>("original");
  const [probe, setProbe] = useState<"yes" | "no" | "unknown">("unknown");
  const [musicVolume, setMusicVolume] = useState(1);
  const [fadeOut, setFadeOut] = useState(0);
  const [videoSound, setVideoSound] = useState(false);
  const [videoSoundVolume, setVideoSoundVolume] = useState(0.5);
  const [wm, setWm] = useState<WatermarkChoice>({ on: false, text: DEFAULT_WATERMARK.text, position: "bottom-right" });

  // Browser and device checks run after mount so the server and first client render agree.
  useEffect(() => {
    const l = exportLimits(detectDevice());
    setLimits(l);
    const d = defaultSettings(l);
    setShortSide(d.shortSide);
    setFps(d.fps);
    const f = supportedFormats();
    setFormats(f);
    const has = (x: ContainerFormat) => f.some((y) => y.format === x);
    // Phones' galleries and share sheets handle MP4 far better than WebM.
    if (l.mobile && has("mp4")) setFormat("mp4");
    else if (f.length && !has("webm")) setFormat(f[0].format);
  }, []);

  const outAspect = aspect ?? previewAspect;
  const total = playerDuration || meta?.duration || 0;
  const { width, height } = exportSize(outAspect, shortSide);
  const content = bgKind === "video" ? "motion" : "static";
  const estBytes = estimateBytes(width, height, fps, audioQuality, total, content);
  const sampleRate = meta?.sampleRate ?? null;
  const memRisk = memoryRisk(
    estimateMemoryBytes({ seconds: total, sampleRate, fileBytes: audioFile?.size ?? 0, outputBytes: estBytes }),
    limits,
  );

  useEffect(() => {
    let stale = false;
    void probeEncoder(format, width, height, fps).then((r) => !stale && setProbe(r));
    return () => {
      stale = true;
    };
  }, [format, width, height, fps]);

  const timedCount = lines.filter((l) => l.start !== null).length;
  const supported = exportSupported() && formats.length > 0;
  const sizeOptions = QUALITIES.filter((q) => q.shortSide <= limits.maxShortSide);
  const fpsOptions = FPS_OPTIONS.filter((f) => f <= limits.maxFps);

  const watermark: WatermarkSpec | null = licensed
    ? wm.on
      ? { ...DEFAULT_WATERMARK, text: wm.text.trim() || DEFAULT_WATERMARK.text, position: wm.position }
      : null
    : DEFAULT_WATERMARK;

  return (
    <div className="space-y-4">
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

      <SegmentedField
        label="Video shape"
        value={outAspect}
        options={(Object.keys(ASPECTS) as AspectKey[]).map((k) => ({ value: k, label: k }))}
        onChange={setAspect}
      />

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Size"
          value={shortSide}
          options={sizeOptions.map((q) => ({ value: q.shortSide, label: q.label }))}
          onChange={setShortSide}
        />
        <SelectField
          label="Frame rate"
          value={fps}
          options={fpsOptions.map((v) => ({ value: v, label: `${v} fps` }))}
          onChange={setFps}
        />
      </div>
      <p className="tnum -mt-1 text-xs text-mute">
        {width}×{height} · video about {(videoBitrate(width, height, fps, content) / 1e6).toFixed(1)} Mbps
        {total > 0 && ` · file about ${bytesText(estBytes)}`}
        {content === "static" && " · colour and image backgrounds compress well, so files stay small"}
      </p>
      {limits.mobile && (
        <p className="text-xs text-mute">
          On phones and tablets the largest size is {limits.maxShortSide === 720 ? "720p" : "1080p"} at 30 fps, to stay
          within the device's memory.
        </p>
      )}
      {probe === "no" && (
        <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 px-3 py-2 text-sm text-red-200">
          This browser's video encoder says it can't handle {width}×{height} at {fps} fps. Choose a smaller size or a
          lower frame rate.
        </p>
      )}
      {!limits.mobile && (shortSide >= 1440 || (shortSide >= 1080 && fps === 60)) && (
        <p className="text-xs text-mute">
          Recording at this size and speed needs a fast computer. If the result stutters, a lower setting will look
          smoother.
        </p>
      )}
      {memRisk === "high" && (
        <p role="alert" className="rounded-lg border border-stage/50 bg-stage/10 px-3 py-2 text-sm">
          This song at this setting may run out of memory on this device. A lower size or frame rate is safer
          {limits.mobile ? ", and closing other tabs and apps helps" : ""}.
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
            Keeps the song's own sample rate where the device allows it and uses the highest bitrate. The sound is
            still compressed, as in any video file.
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

      <LicenseSection value={wm} onChange={setWm} />

      <p className="text-sm text-mute">
        Exports record in real time{total > 0 ? `, so each takes about ${formatClock(total)}` : ""}, and run silently.
        You can keep editing while one runs. Keep this tab in front: if you switch away, the export pauses and carries
        on when you come back.
        {limits.mobile ? " On a phone, also keep the screen on." : ""}
      </p>

      <button
        type="button"
        onClick={() =>
          onAdd(
            {
              format,
              shortSide,
              fps,
              audioQuality,
              sampleRate,
              musicVolume,
              videoSoundVolume: videoSound && bgKind === "video" ? videoSoundVolume : 0,
              fadeOut,
              watermark,
              licenseToken,
            },
            outAspect,
          )
        }
        disabled={!audioFile || !supported}
        className="rounded-lg bg-stage px-5 py-2.5 font-semibold text-ink hover:brightness-110 disabled:opacity-40"
      >
        Add to queue
      </button>
    </div>
  );
}
