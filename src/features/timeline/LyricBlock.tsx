"use client";

import { memo, useRef } from "react";
import { Rnd } from "react-rnd";
import type { LyricLine } from "@/types/lyrics";
import { useProjectStore } from "@/store/project-store";
import { snapTime, useTimelineStore } from "@/store/timeline-store";

export const LANE_H = 40;
export const LANE_GAP = 4;

interface Props {
  line: LyricLine;
  lane: number;
  pps: number;
  selected: boolean;
  snapOn: boolean;
  snapStep: number;
}

function LyricBlockImpl({ line, lane, pps, selected, snapOn, snapStep }: Readonly<Props>) {
  const rnd = useRef<Rnd>(null);
  const setLineTimes = useProjectStore((s) => s.setLineTimes);
  const select = useTimelineStore((s) => s.select);

  const start = line.start as number;
  const end = line.end as number;
  const y = lane * (LANE_H + LANE_GAP);
  const snap = (t: number) => snapTime(t, snapOn, snapStep);

  /** Re-sync Rnd's internal state with the (clamped) value the store settled on. */
  function resync() {
    const l = useProjectStore.getState().lines.find((x) => x.id === line.id);
    if (!l || l.start === null || l.end === null) return;
    rnd.current?.updatePosition({ x: l.start * pps, y });
    rnd.current?.updateSize({ width: (l.end - l.start) * pps, height: LANE_H });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const step = (snapOn ? snapStep : 0.01) * (e.shiftKey ? 10 : 1) * dir;
    if (e.altKey) setLineTimes(line.id, start, end + step);
    else setLineTimes(line.id, start + step, end + step);
  }

  const handle = "!w-2 pointer-coarse:!w-5 !cursor-ew-resize bg-stage/70 opacity-0 hover:opacity-100 focus:opacity-100";

  return (
    <Rnd
      ref={rnd}
      bounds="parent"
      dragAxis="x"
      position={{ x: start * pps, y }}
      size={{ width: Math.max((end - start) * pps, 6), height: LANE_H }}
      minWidth={Math.max(0.1 * pps, 6)}
      enableResizing={{ left: true, right: true }}
      resizeHandleClasses={{ left: handle, right: handle }}
      onMouseDown={() => select(line.id)}
      onDragStop={(_e, d) => {
        const ns = snap(d.x / pps);
        setLineTimes(line.id, ns, ns + (end - start));
        resync();
      }}
      onResizeStop={(_e, dir, ref, _delta, pos) => {
        if (dir === "left") setLineTimes(line.id, snap(pos.x / pps), end);
        else setLineTimes(line.id, start, snap((pos.x + ref.offsetWidth) / pps));
        resync();
      }}
      className="z-10 touch-none"
    >
      <div
        role="button"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => select(line.id)}
        aria-label={`Lyric "${line.text || "empty"}", ${start.toFixed(2)} to ${end.toFixed(2)} seconds. Arrow keys move, Alt plus arrows change the end.`}
        title={line.text}
        className={`flex h-full w-full cursor-grab select-none items-center overflow-hidden rounded-md border px-2 text-sm active:cursor-grabbing ${
          selected
            ? "border-stage bg-stage/25 text-text"
            : "border-line bg-raised text-text hover:border-mute"
        }`}
      >
        <span className="truncate">{line.text || "…"}</span>
      </div>
    </Rnd>
  );
}

export const LyricBlock = memo(LyricBlockImpl);
