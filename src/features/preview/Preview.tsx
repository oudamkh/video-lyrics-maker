"use client";

import { useEffect, useRef } from "react";
import { ASPECTS } from "@/lib/aspect";
import { renderFrame, type BackgroundSource } from "@/lib/render/frame";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";
import type { AspectKey } from "@/types/style";
import type { LyricLine } from "@/types/lyrics";

export function Preview() {
  const aspect = useStyleStore((s) => s.aspect);
  const setAspect = useStyleStore((s) => s.setAspect);
  const bgUrl = useStyleStore((s) => s.background.url);
  const bgKind = useStyleStore((s) => s.background.kind);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dirty = useRef(true);
  const sourceRef = useRef<BackgroundSource | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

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
        dirty.current = false;
        const { lines } = useProjectStore.getState();
        const { style, background } = useStyleStore.getState();
        let t = player.now();
        let frameLines: LyricLine[] = lines;

        // Nothing timed yet: show a sample so styling is visible.
        if (!lines.some((l) => l.start !== null)) {
          const text = lines.find((l) => l.text.trim())?.text ?? "Your lyrics appear here";
          frameLines = [{ id: "sample", text, start: 0, end: 4, }];
          t = 2.2;
        }

        renderFrame(ctx, W, H, { t, lines: frameLines, style, background, source: sourceRef.current });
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
        <canvas
          ref={canvasRef}
          width={w}
          height={h}
          role="img"
          aria-label="Lyric video preview"
          className="max-h-[56vh] max-w-full rounded-md"
        />
      </div>
    </section>
  );
}
