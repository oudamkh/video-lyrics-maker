"use client";

import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { formatClock } from "@/lib/time";
import { usePlayerStore } from "@/store/player-store";

const RATES = [0.5, 0.75, 1, 1.25, 1.5];

export function TransportControls() {
  const { ready, playing, currentTime, duration, rate, toggle, skip, setRate } = usePlayerStore();
  const btn =
    "grid size-10 place-items-center rounded-full text-text hover:bg-raised disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2">
      <button type="button" className={btn} disabled={!ready} onClick={() => skip(-5)} aria-label="Back 5 seconds">
        <RotateCcw aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        disabled={!ready}
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play"}
        className="grid size-12 place-items-center rounded-full bg-stage text-ink hover:brightness-110 disabled:opacity-40"
      >
        {playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
      </button>
      <button type="button" className={btn} disabled={!ready} onClick={() => skip(5)} aria-label="Forward 5 seconds">
        <RotateCw aria-hidden className="size-4" />
      </button>

      <p className="tnum ml-2 text-sm" aria-live="off">
        {formatClock(currentTime)} <span className="text-mute">/ {formatClock(duration)}</span>
      </p>

      <label className="ml-auto flex items-center gap-2 text-sm text-mute">
        Speed
        <select
          value={rate}
          disabled={!ready}
          onChange={(e) => setRate(Number(e.target.value))}
          className="rounded-md border border-line bg-raised px-2 py-1 text-text"
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
