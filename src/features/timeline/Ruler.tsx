"use client";

import { formatClock } from "@/lib/time";

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300];

export function Ruler({ duration, pps }: Readonly<{ duration: number; pps: number }>) {
  const step = STEPS.find((s) => s * pps >= 80) ?? 600;
  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += step) ticks.push(t);

  return (
    <div className="relative h-7 border-b border-line" aria-hidden>
      {ticks.map((t) => (
        <div key={t} className="absolute top-0 h-full" style={{ left: t * pps }}>
          <div className="h-2 w-px bg-mute" />
          <span className="tnum absolute left-1 top-2 text-[11px] text-mute">{formatClock(t)}</span>
        </div>
      ))}
    </div>
  );
}
