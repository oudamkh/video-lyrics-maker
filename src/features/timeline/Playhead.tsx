"use client";

import { useEffect, type RefObject } from "react";
import { usePlayerStore } from "@/store/player-store";

export function Playhead({
  pps,
  scrollerRef,
}: Readonly<{
  pps: number;
  scrollerRef: RefObject<HTMLDivElement | null>;
}>) {
  const t = usePlayerStore((s) => s.currentTime);
  const playing = usePlayerStore((s) => s.playing);
  const x = t * pps;

  // Follow the playhead while playing.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !playing) return;
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 48) {
      el.scrollLeft = Math.max(0, x - 48);
    }
  }, [x, playing, scrollerRef]);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 left-0 z-20 w-px bg-stage"
      style={{ transform: `translateX(${x}px)` }}
    >
      <div className="absolute -left-1.25 top-0 size-0 border-x-[5.5px] border-t-8 border-x-transparent border-t-stage" />
    </div>
  );
}
