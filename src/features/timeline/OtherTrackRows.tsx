"use client";

import { memo } from "react";
import { useProjectStore } from "@/store/project-store";
import { visibleLines } from "@/lib/virtual";

/** Read-only strips for the tracks you aren't editing. Click one to edit that track. */
function OtherTrackRowsImpl({ pps, fromPx, toPx }: { pps: number; fromPx: number; toPx: number }) {
  const tracks = useProjectStore((s) => s.tracks);
  const activeTrackId = useProjectStore((s) => s.activeTrackId);
  const setActiveTrack = useProjectStore((s) => s.setActiveTrack);
  const others = tracks.filter((t) => t.id !== activeTrackId);
  if (others.length === 0) return null;

  return (
    <div className="border-t border-line/60">
      {others.map((t) => (
        <div
          key={t.id}
          role="button"
          tabIndex={0}
          onClick={() => setActiveTrack(t.id)}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setActiveTrack(t.id))}
          aria-label={`Edit track ${t.name}`}
          className={`relative h-6 cursor-pointer hover:bg-white/5 ${t.visible ? "" : "opacity-40"}`}
        >
          {visibleLines(t.lines, pps, fromPx, toPx).map((l) => (
            <div
              key={l.id}
              className="absolute top-1 h-4 overflow-hidden rounded-sm bg-mute/30 px-1 text-[10px] leading-4 text-mute"
              style={{ left: (l.start as number) * pps, width: Math.max(((l.end as number) - (l.start as number)) * pps, 3) }}
            >
              {t.name}: {l.text}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export const OtherTrackRows = memo(OtherTrackRowsImpl);
