"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Magnet, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { PPS_MAX, PPS_MIN, SNAP_STEPS, useTimelineStore } from "@/store/timeline-store";
import type { LyricLine } from "@/types/lyrics";
import { LANE_GAP, LANE_H, LyricBlock } from "./LyricBlock";
import { FIT_TIMELINE_EVENT } from "@/lib/shortcut-actions";
import { visibleLines, visibleWindow } from "@/lib/virtual";
import { OtherTrackRows } from "./OtherTrackRows";
import { Playhead } from "./Playhead";
import { Ruler } from "./Ruler";
import { SelectedLineEditor } from "./SelectedLineEditor";

/** Greedy lane packing so overlapping lines stay visible. */
function assignLanes(lines: LyricLine[]) {
  const timed = lines
    .filter((l) => l.start !== null && l.end !== null)
    .sort((a, b) => (a.start as number) - (b.start as number));
  const laneEnds: number[] = [];
  const map = new Map<string, number>();
  for (const l of timed) {
    let lane = laneEnds.findIndex((e) => e <= (l.start as number));
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = l.end as number;
    map.set(l.id, lane);
  }
  return { map, laneCount: Math.max(1, laneEnds.length) };
}

export function Timeline() {
  const lines = useProjectStore((s) => s.lines);
  const duration = usePlayerStore((s) => s.duration);
  const ready = usePlayerStore((s) => s.ready);
  const seek = usePlayerStore((s) => s.seek);
  const { pps, snapOn, snapStep, selectedId, setPps, setSnapOn, setSnapStep } = useTimelineStore();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 1200 });

  const { map: lanes, laneCount } = useMemo(() => assignLanes(lines), [lines]);
  const untimed = lines.filter((l) => l.start === null).length;
  const width = Math.max(duration * pps, 1);
  const lanesHeight = laneCount * (LANE_H + LANE_GAP) + LANE_GAP;

  // Virtualisation: only blocks and ticks near the viewport are mounted.
  const win = visibleWindow(view.left, view.width, width);
  const shown = useMemo(
    () => visibleLines(lines, pps, win.from, win.to, selectedId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, pps, win.from, win.to, selectedId],
  );

  const readView = useCallback(() => {
    const el = scrollerRef.current;
    if (el) setView((v) => (v.left === el.scrollLeft && v.width === el.clientWidth ? v : { left: el.scrollLeft, width: el.clientWidth }));
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(readView);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(el);
    readView();
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [ready, readView]);

  // Ctrl/Cmd + wheel zooms around the cursor.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!el || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const { pps: cur, setPps: set } = useTimelineStore.getState();
      const rect = el.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const timeAtCursor = (el.scrollLeft + anchorX) / cur;
      set(cur * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      const next = useTimelineStore.getState().pps;
      requestAnimationFrame(() => {
        el.scrollLeft = timeAtCursor * next - anchorX;
      });
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function seekFromPointer(e: React.PointerEvent) {
    const el = scrollerRef.current;
    if (!el || !ready) return;
    const x = e.clientX - el.getBoundingClientRect().left + el.scrollLeft;
    seek(x / pps);
  }

  const fit = useCallback(() => {
    const el = scrollerRef.current;
    const d = usePlayerStore.getState().duration;
    if (!el || !d) return;
    useTimelineStore.getState().setPps((el.clientWidth - 16) / d);
    el.scrollLeft = 0;
  }, []);

  useEffect(() => {
    window.addEventListener(FIT_TIMELINE_EVENT, fit);
    return () => window.removeEventListener(FIT_TIMELINE_EVENT, fit);
  }, [fit]);

  const iconBtn = "grid size-8 place-items-center rounded-md border border-line hover:bg-raised disabled:opacity-40";
  const gridPx = snapStep * pps;

  return (
    <section aria-label="Timeline" className="space-y-3 rounded-xl border border-line bg-panel/60 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-base font-semibold">Timeline</h2>

        <div className="flex items-center gap-2" role="group" aria-label="Zoom">
          <button type="button" className={iconBtn} aria-label="Zoom out" onClick={() => setPps(pps / 1.25)}>
            <ZoomOut aria-hidden className="size-4" />
          </button>
          <input
            type="range"
            min={PPS_MIN}
            max={PPS_MAX}
            value={pps}
            onChange={(e) => setPps(Number(e.target.value))}
            aria-label="Zoom level"
            className="w-28 accent-[var(--color-stage)]"
          />
          <button type="button" className={iconBtn} aria-label="Zoom in" onClick={() => setPps(pps * 1.25)}>
            <ZoomIn aria-hidden className="size-4" />
          </button>
          <button type="button" className={iconBtn} aria-label="Fit whole song" onClick={fit} disabled={!duration}>
            <Maximize2 aria-hidden className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Snap">
          <button
            type="button"
            aria-pressed={snapOn}
            onClick={() => setSnapOn(!snapOn)}
            className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
              snapOn ? "border-stage bg-stage/15" : "border-line hover:bg-raised"
            }`}
          >
            <Magnet aria-hidden className="size-4" />
            Snap
          </button>
          <select
            value={snapStep}
            onChange={(e) => setSnapStep(Number(e.target.value))}
            aria-label="Snap step"
            className="rounded-md border border-line bg-raised px-2 py-1.5 text-sm"
          >
            {SNAP_STEPS.map((s) => (
              <option key={s} value={s}>
                {s} s
              </option>
            ))}
          </select>
        </div>
      </div>

      {!ready ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-mute">
          Add a song and time some lyrics to see them here.
        </p>
      ) : (
        <>
          <div ref={scrollerRef} className="overflow-x-auto rounded-lg border border-line bg-ink">
            <div className="relative" style={{ width }}>
              <div onPointerDown={seekFromPointer} className="cursor-pointer">
                <Ruler pps={pps} fromPx={win.from} toPx={win.to} />
              </div>
              <div
                className="relative cursor-pointer"
                style={{
                  height: lanesHeight,
                  backgroundImage:
                    snapOn && gridPx >= 6
                      ? "linear-gradient(to right, rgb(255 255 255 / 0.06) 1px, transparent 1px)"
                      : undefined,
                  backgroundSize: `${gridPx}px 100%`,
                }}
                onPointerDown={(e) => e.target === e.currentTarget && seekFromPointer(e)}
              >
                {shown.map((line) => (
                  <LyricBlock
                    key={line.id}
                    line={line}
                    lane={lanes.get(line.id) ?? 0}
                    pps={pps}
                    selected={line.id === selectedId}
                    snapOn={snapOn}
                    snapStep={snapStep}
                  />
                ))}
              </div>
              <OtherTrackRows pps={pps} fromPx={win.from} toPx={win.to} />
              <Playhead pps={pps} scrollerRef={scrollerRef} />
            </div>
          </div>

          <p className="text-xs text-mute">
            Drag a block to move it, drag its edges to resize. With a block focused, arrow keys nudge it
            (Shift for ×10, Alt to change the end). Ctrl + scroll zooms. Press ? for all shortcuts.
            {untimed > 0 && ` ${untimed} ${untimed === 1 ? "line isn't" : "lines aren't"} timed yet — use Karaoke sync.`}
          </p>
          <SelectedLineEditor />
        </>
      )}
    </section>
  );
}
