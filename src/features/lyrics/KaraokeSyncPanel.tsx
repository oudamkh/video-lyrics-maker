"use client";

import { useEffect } from "react";
import { Undo2, Timer } from "lucide-react";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";

function isTypingTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(el.tagName) || el.isContentEditable);
}

export function KaraokeSyncPanel() {
  const { lines, syncIndex, stamp, stepBack, setSyncIndex } = useProjectStore();
  const { ready, playing, toggle } = usePlayerStore();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        stamp();
      } else if (e.code === "Backspace") {
        e.preventDefault();
        stepBack();
      } else if (e.code === "KeyP") {
        toggle();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stamp, stepBack, toggle]);

  if (lines.length === 0) {
    return <p className="text-sm text-mute">Import lyrics on the Lyrics tab, then come back to time them.</p>;
  }

  const done = syncIndex >= lines.length;
  const row = (i: number) => lines[i]?.text || "";

  return (
    <div className="space-y-4">
      <p className="text-sm text-mute">
        Play the song. When a line starts, press <kbd className="rounded bg-raised px-1.5 py-0.5 text-text">Space</kbd>.
        Press <kbd className="rounded bg-raised px-1.5 py-0.5 text-text">Backspace</kbd> to redo the last line,
        and <kbd className="rounded bg-raised px-1.5 py-0.5 text-text">P</kbd> to play or pause.
      </p>

      <div
        className="space-y-3 rounded-xl border border-line bg-panel p-5 text-center"
        aria-live="polite"
      >
        <p className="truncate text-sm text-mute">{row(syncIndex - 1) || "\u00a0"}</p>
        <p className="min-h-[2.5rem] text-2xl font-semibold text-stage">
          {done ? "All lines timed" : row(syncIndex) || "(empty line)"}
        </p>
        <p className="truncate text-sm text-mute">{row(syncIndex + 1) || "\u00a0"}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={stamp}
          disabled={!ready || done}
          className="flex items-center gap-2 rounded-lg bg-stage px-5 py-2.5 font-semibold text-ink hover:brightness-110 disabled:opacity-40"
        >
          <Timer aria-hidden className="size-4" />
          Stamp line
        </button>
        <button
          type="button"
          onClick={stepBack}
          disabled={syncIndex === 0}
          className="flex items-center gap-2 rounded-lg border border-line px-4 py-2.5 text-sm hover:bg-raised disabled:opacity-40"
        >
          <Undo2 aria-hidden className="size-4" />
          Redo previous
        </button>
        <button
          type="button"
          onClick={() => setSyncIndex(0)}
          className="rounded-lg border border-line px-4 py-2.5 text-sm hover:bg-raised"
        >
          Start from line 1
        </button>
        {!playing && ready && <span className="text-sm text-mute">Paused</span>}
      </div>

      <div
        role="progressbar"
        aria-label="Lines timed"
        aria-valuemin={0}
        aria-valuemax={lines.length}
        aria-valuenow={Math.min(syncIndex, lines.length)}
        className="h-1.5 overflow-hidden rounded-full bg-raised"
      >
        <div
          className="h-full bg-stage transition-[width]"
          style={{ width: `${(Math.min(syncIndex, lines.length) / lines.length) * 100}%` }}
        />
      </div>
    </div>
  );
}
