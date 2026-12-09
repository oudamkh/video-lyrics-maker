"use client";

import { useMemo } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { formatLrcTime } from "@/lib/time";
import { serializeLrc } from "@/lib/lrc";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import { LyricsImport } from "./LyricsImport";

export function LyricsEditor() {
  const { lines, lrcMeta, meta, updateText, removeLine, addLine, clearTimes } = useProjectStore();
  const currentTime = usePlayerStore((s) => s.currentTime);
  const seek = usePlayerStore((s) => s.seek);
  const ready = usePlayerStore((s) => s.ready);

  const activeId = useMemo(() => {
    const hit = lines.find(
      (l) => l.start !== null && l.end !== null && currentTime >= l.start && currentTime < l.end,
    );
    return hit?.id ?? null;
  }, [lines, currentTime]);

  function exportLrc() {
    const header = { ...lrcMeta };
    if (meta?.title && !header.ti) header.ti = meta.title;
    if (meta?.artist && !header.ar) header.ar = meta.artist;
    const blob = new Blob([serializeLrc(lines, header)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${meta?.title ?? "lyrics"}.lrc`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (lines.length === 0) return <LyricsImport />;

  const timedCount = lines.filter((l) => l.start !== null).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="tnum mr-auto text-sm text-mute">
          {timedCount} of {lines.length} lines timed
        </p>
        <button
          type="button"
          onClick={clearTimes}
          className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
        >
          Clear timing
        </button>
        <button
          type="button"
          onClick={exportLrc}
          disabled={timedCount === 0}
          className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-40"
        >
          <Download aria-hidden className="size-4" />
          Export .lrc
        </button>
      </div>

      <ol className="max-h-[28rem] space-y-1 overflow-y-auto pr-1">
        {lines.map((line, i) => {
          const active = line.id === activeId;
          return (
            <li
              key={line.id}
              aria-current={active ? "true" : undefined}
              className={`flex items-center gap-2 rounded-lg border px-2 py-1 ${
                active ? "border-stage bg-stage/10" : "border-transparent hover:bg-panel"
              }`}
            >
              <button
                type="button"
                disabled={line.start === null || !ready}
                onClick={() => line.start !== null && seek(line.start)}
                aria-label={`Seek to line ${i + 1}`}
                className="tnum w-20 shrink-0 rounded px-1 py-1 text-left text-xs text-mute hover:text-stage disabled:hover:text-mute"
              >
                {line.start === null ? "--:--.--" : formatLrcTime(line.start)}
              </button>
              <input
                value={line.text}
                onChange={(e) => updateText(line.id, e.target.value)}
                aria-label={`Lyric line ${i + 1}`}
                className="min-w-0 flex-1 bg-transparent py-1 text-sm"
              />
              <button
                type="button"
                onClick={() => removeLine(line.id)}
                aria-label={`Delete line ${i + 1}`}
                className="rounded p-1.5 text-mute hover:bg-raised hover:text-red-300"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={addLine}
        className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
      >
        <Plus aria-hidden className="size-4" />
        Add line
      </button>
    </div>
  );
}
