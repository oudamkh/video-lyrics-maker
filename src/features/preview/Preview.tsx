"use client";

import { useEffect, useRef } from "react";
import { ASPECTS } from "@/lib/aspect";
import { buildBackgroundCache, renderFrame, type BackgroundSource, type WatermarkRender } from "@/lib/render/frame";
import { recordPreviewFrame, resetFrameClock } from "@/lib/metrics";
import { useWatermarkStore } from "@/store/watermark-store";
import { PreviewOverlay } from "./PreviewOverlay";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { AspectKey } from "@/types/style";
import { layersFromTracks } from "@/lib/tracks";
import type { Layer } from "@/lib/render/frame";

export function Preview() {
  const aspect = useStyleStore((s) => s.aspect);
  const setAspect = useStyleStore((s) => s.setAspect);
  const bgUrl = useStyleStore((s) => s.background.url);
  const bgKind = useStyleStore((s) => s.background.kind);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dirty = useRef(true);
  const sourceRef = useRef<BackgroundSource | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const logoRef = useRef<{ file: File; bitmap: ImageBitmap } | null>(null);

  // Load the background image / video.
  useEffect(() => {
    sourceRef.current = null;
    videoRef.current = null;
    dirty.current = true;
    if (!bgUrl || bgKind === "color") return;

    if (bgKind === "image") {
      const img = new Image();
      img.onload = () => {
        sourceRef.current = { el: img, w: img.naturalWidth, h: img.naturalHeight };
        dirty.current = true;
      };
      img.src = bgUrl;
      return () => {
        img.onload = null;
      };
    }

    const v = document.createElement("video");
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadeddata = () => {
      sourceRef.current = { el: v, w: v.videoWidth, h: v.videoHeight };
      videoRef.current = v;
      dirty.current = true;
    };
    v.onseeked = () => {
      dirty.current = true;
    };
    v.src = bgUrl;
    return () => {
      v.pause();
      v.onloadeddata = null;
      v.onseeked = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [bgUrl, bgKind]);

  // Render loop: redraw while playing, or when anything it depends on changed.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { w: W, h: H } = ASPECTS[aspect];
    dirty.current = true;

    const markDirty = () => {
      dirty.current = true;
    };
    const unsubs = [
      useStyleStore.subscribe(markDirty),
      useProjectStore.subscribe(markDirty),
      usePlayerStore.subscribe(markDirty),
      useWatermarkStore.subscribe(markDirty),
    ];

    let raf = 0;
    const tick = () => {
      const player = usePlayerStore.getState();
      const video = videoRef.current;

      if (video && video.readyState >= 2 && video.duration) {
        const expected = player.now() % video.duration;
        if (player.playing) {
          if (video.paused) void video.play().catch(() => {});
          const drift = Math.abs(video.currentTime - expected);
          if (drift > 0.4 && drift < video.duration - 0.4) video.currentTime = expected;
        } else {
          if (!video.paused) video.pause();
          if (Math.abs(video.currentTime - expected) > 0.04) video.currentTime = expected;
        }
      }

      if (player.playing || dirty.current) {
        const drawStart = performance.now();
        dirty.current = false;
        const { tracks } = useProjectStore.getState();
        const { style, background } = useStyleStore.getState();
        let t = player.now();
        let layers: Layer[] = layersFromTracks(tracks);

        // Nothing timed yet: show a sample so styling is visible.
        if (!layers.some((l) => l.lines.some((x) => x.start !== null))) {
          const text = tracks.flatMap((tr) => tr.lines).find((l) => l.text.trim())?.text ?? "Your lyrics appear here";
          layers = [{ lines: [{ id: "sample", text, start: 0, end: 4 }], style }];
          t = 2.2;
        }

        // a still background is drawn once and copied each frame; a video background changes every frame
        let bgCache: HTMLCanvasElement | null = null;
        if (!videoRef.current) {
          const key = `${W}x${H}|${background.color}|${background.dim}|${background.url ?? ""}|${sourceRef.current ? "src" : "nosrc"}`;
          if (cacheRef.current?.key !== key) {
            cacheRef.current = {
              key,
              canvas: buildBackgroundCache((w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }), W, H, background, sourceRef.current) as HTMLCanvasElement,
            };
          }
          bgCache = cacheRef.current.canvas;
        }

        // the watermark shows on the preview when asked to
        const wm = useWatermarkStore.getState();
        let watermark: WatermarkRender | null = null;
        if (wm.config.enabled && wm.config.showInPreview) {
          let logo: WatermarkRender["logo"] = null;
          if (wm.logo) {
            if (logoRef.current?.file !== wm.logo) {
              const file = wm.logo;
              logoRef.current = null;
              void createImageBitmap(file).then((bitmap) => {
                logoRef.current = { file, bitmap };
                dirty.current = true;
              });
            }
            if (logoRef.current) logo = { el: logoRef.current.bitmap, w: logoRef.current.bitmap.width, h: logoRef.current.bitmap.height };
          }
          watermark = { config: wm.config, logo };
        }

        renderFrame(ctx, W, H, { t, layers, background, source: sourceRef.current, bgCache, watermark, duration: player.duration || undefined });
        recordPreviewFrame(performance.now() - drawStart);
      } else {
        resetFrameClock();
      }
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      unsubs.forEach((u) => u());
    };
  }, [aspect]);

  const { w, h } = ASPECTS[aspect];

  return (
    <section aria-label="Preview" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold">Preview</h2>
        <div role="radiogroup" aria-label="Video shape" className="flex gap-1 rounded-lg bg-panel p-1">
          {(Object.keys(ASPECTS) as AspectKey[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={aspect === k}
              aria-label={ASPECTS[k].label}
              onClick={() => setAspect(k)}
              className={`rounded-md px-3 py-1 text-sm ${
                aspect === k ? "bg-raised text-text" : "text-mute hover:text-text"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="grid place-items-center rounded-xl border border-line bg-panel p-3">
        <div className="relative w-fit max-w-full">
          <canvas
            ref={canvasRef}
            width={w}
            height={h}
            role="img"
            aria-label="Lyric video preview"
            className="block max-h-[56vh] max-w-full rounded-md"
          />
          <PreviewOverlay W={w} H={h} />
        </div>
      </div>
      <p className="text-xs text-mute">Drag the lyrics to move them. Double-click to centre; Alt turns off snapping.</p>
    </section>
  );
}
