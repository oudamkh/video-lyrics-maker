"use client";

import { memo } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { safeFileName } from "@/lib/filename";
import { formatLrcTime } from "@/lib/time";
import { serializeLrc } from "@/lib/lrc";
import { usePlayerStore } from "@/store/player-store";
import { useProjectStore } from "@/store/project-store";
import type { LyricLine } from "@/types/lyrics";
import { LyricsImport } from "./LyricsImport";

function findActiveId(lines: LyricLine[], t: number): string | null {
  const hit = lines.find((l) => l.start !== null && l.end !== null && t >= l.start && t < l.end);
  return hit?.id ?? null;
}

interface RowProps {
  line: LyricLine;
  index: number;
  active: boolean;
  canSeek: boolean;
  onSeek: (t: number) => void;
  onText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
}

// Memoised: playback moves the highlight every few frames, and without this every row (there can
// be thousands) re-rendered each time. Now only the row that gains or loses the highlight does.
const LyricRow = memo(function LyricRow({ line, index, active, canSeek, onSeek, onText, onRemove }: RowProps) {
  return (
    <li
      aria-current={active ? "true" : undefined}
      className={`flex items-center gap-2 rounded-lg border px-2 py-1 ${
        active ? "border-stage bg-stage/10" : "border-transparent hover:bg-panel"
      }`}
    >
      <button
        type="button"
        disabled={line.start === null || !canSeek}
        onClick={() => line.start !== null && onSeek(line.start)}
        aria-label={`Seek to line ${index + 1}`}
        className="tnum w-20 shrink-0 rounded px-1 py-1 text-left text-xs text-mute hover:text-stage disabled:hover:text-mute"
      >
        {line.start === null ? "--:--.--" : formatLrcTime(line.start)}
      </button>
      <input
        value={line.text}
        onChange={(e) => onText(line.id, e.target.value)}
        aria-label={`Lyric line ${index + 1}`}
        className="min-w-0 flex-1 bg-transparent py-1 text-sm"
      />
      <button
        type="button"
        onClick={() => onRemove(line.id)}
        aria-label={`Delete line ${index + 1}`}
        className="rounded p-1.5 text-mute hover:bg-raised hover:text-red-300"
      >
        <Trash2 aria-hidden className="size-4" />
      </button>
    </li>
  );
});

export function LyricsEditor() {
  const { lines, lrcMeta, meta, updateText, removeLine, addLine, clearTimes } = useProjectStore();
  const seek = usePlayerStore((s) => s.seek);
  const ready = usePlayerStore((s) => s.ready);
  // Returns an id, not the time, so this component re-renders only when the active line changes.
  const activeId = usePlayerStore((s) => findActiveId(lines, s.currentTime));

  function exportLrc() {
    const header = { ...lrcMeta };
    if (meta?.title && !header.ti) header.ti = meta.title;
    if (meta?.artist && !header.ar) header.ar = meta.artist;
    const blob = new Blob([serializeLrc(lines, header)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${safeFileName(meta?.title, "lyrics")}.lrc`;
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
        {lines.map((line, i) => (
          <LyricRow
            key={line.id}
            line={line}
            index={i}
            active={line.id === activeId}
            canSeek={ready}
            onSeek={seek}
            onText={updateText}
            onRemove={removeLine}
          />
        ))}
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
