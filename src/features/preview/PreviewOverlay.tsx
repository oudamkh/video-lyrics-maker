"use client";

import { useRef, useState } from "react";
import { layerBox } from "@/lib/render/frame";
import { clampCenter, dragPosition, type DragStart } from "@/lib/position";
import { useProjectStore } from "@/store/project-store";
import { useStyleStore } from "@/store/style-store";

/**
 * Drag the lyrics on the preview to place them. One box per visible track; grabbing a box makes
 * that track the one being edited, and the position lives in its style (so undo, templates and export all see it).
 * Arrow keys nudge a focused box; double-click puts it back in the centre. Alt while dragging turns snapping off.
 */
export function PreviewOverlay({ W, H }: { W: number; H: number }) {
  const tracks = useProjectStore((s) => s.tracks);
  const activeId = useProjectStore((s) => s.activeTrackId);
  const setActiveTrack = useProjectStore((s) => s.setActiveTrack);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drag = useRef<(DragStart & { id: string }) | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [dragging, setDragging] = useState(false);

  const move = (pos: { posX?: number; posY?: number }) => useStyleStore.getState().setStyle(pos);

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden rounded-md" data-testid="preview-overlay">
      {guides.x !== null && <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-stage/80" style={{ left: `${guides.x * 100}%` }} />}
      {guides.y !== null && <div aria-hidden className="pointer-events-none absolute inset-x-0 h-px bg-stage/80" style={{ top: `${guides.y * 100}%` }} />}

      {tracks
        .filter((t) => t.visible)
        .map((t) => {
          const b = layerBox(t.style, W, H);
          const active = t.id === activeId;
          const boxFrac = { w: t.style.maxWidth, h: b.h / H };
          return (
            <div
              key={t.id}
              role="button"
              tabIndex={0}
              aria-label={`Move the lyrics of ${t.name}. Drag, or use the arrow keys. Double-click to centre.`}
              data-testid="lyric-box"
              data-track={t.name}
              className={`group absolute cursor-grab touch-none rounded-md border border-dashed outline-offset-2 active:cursor-grabbing ${
                active ? "border-stage/70 hover:border-stage" : "border-white/25 hover:border-white/60"
              } ${dragging && drag.current?.id === t.id ? "!border-solid !border-stage bg-stage/10" : ""}`}
              style={{ left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, height: `${(b.h / H) * 100}%` }}
              onPointerDown={(e) => {
                const rect = wrapRef.current?.getBoundingClientRect();
                if (!rect || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setActiveTrack(t.id); // style panel + undo now refer to this track
                drag.current = { id: t.id, pointerX: e.clientX, pointerY: e.clientY, posX: t.style.posX ?? 0.5, posY: t.style.posY };
                setDragging(true);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                const rect = wrapRef.current?.getBoundingClientRect();
                if (!d || !rect || d.id !== t.id) return;
                const r = dragPosition(d, { x: e.clientX, y: e.clientY }, { width: rect.width, height: rect.height }, boxFrac, e.altKey);
                move({ posX: r.posX, posY: r.posY });
                setGuides({ x: r.guideX, y: r.guideY });
              }}
              onPointerUp={() => {
                drag.current = null;
                setDragging(false);
                setGuides({ x: null, y: null });
              }}
              onPointerCancel={() => {
                drag.current = null;
                setDragging(false);
                setGuides({ x: null, y: null });
              }}
              onDoubleClick={() => move({ posX: 0.5, posY: 0.5 })}
              onKeyDown={(e) => {
                const step = e.shiftKey ? 0.05 : 0.01;
                const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
                const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
                if (!dx && !dy) return;
                e.preventDefault(); // keeps the global seek shortcuts out of it
                setActiveTrack(t.id);
                move({
                  posX: clampCenter((t.style.posX ?? 0.5) + dx, boxFrac.w),
                  posY: clampCenter(t.style.posY + dy, boxFrac.h),
                });
              }}
            >
              <span className="pointer-events-none absolute -top-5 left-0 hidden rounded bg-ink/80 px-1.5 text-[11px] text-text group-hover:block group-focus-visible:block">
                {t.name}
              </span>
            </div>
          );
        })}
    </div>
  );
}
