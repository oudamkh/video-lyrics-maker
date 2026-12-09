"use client";

import { useEffect, useRef } from "react";
import type WaveSurferType from "wavesurfer.js";
import { useProjectStore } from "@/store/project-store";
import { usePlayerStore } from "@/store/player-store";

export function Waveform() {
  const url = useProjectStore((s) => s.audioUrl);
  const ready = usePlayerStore((s) => s.ready);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!url || !containerRef.current) return;
    let disposed = false;
    let ws: WaveSurferType | undefined;

    (async () => {
      const { default: WaveSurfer } = await import("wavesurfer.js");
      if (disposed || !containerRef.current) return;
      const player = usePlayerStore.getState();

      ws = WaveSurfer.create({
        container: containerRef.current,
        url,
        height: 104,
        waveColor: "#4a4766",
        progressColor: "#f2b84b",
        cursorColor: "#ece9f7",
        cursorWidth: 2,
        barWidth: 2,
        barGap: 1,
        barRadius: 2,
        normalize: true,
      });

      player.attach(ws);
      ws.on("ready", (d) => {
        player.setDuration(d);
        player.setReady(true);
      });
      ws.on("audioprocess", (t) => player.setTime(t));
      ws.on("timeupdate", (t) => player.setTime(t));
      ws.on("play", () => player.setPlaying(true));
      ws.on("pause", () => player.setPlaying(false));
      ws.on("finish", () => player.setPlaying(false));
    })();

    return () => {
      disposed = true;
      ws?.destroy();
      usePlayerStore.getState().detach();
    };
  }, [url]);

  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div
        ref={containerRef}
        aria-label="Audio waveform. Click to seek."
        className={`min-h-[104px] ${url ? "" : "grid place-items-center"}`}
      >
        {!url && <p className="text-sm text-mute">The waveform appears after you add a song.</p>}
        {url && !ready && <p className="text-sm text-mute">Reading audio…</p>}
      </div>
    </div>
  );
}
